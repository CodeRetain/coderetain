import React from "react";
import TestRenderer, {
  act,
  type ReactTestInstance,
  type ReactTestRenderer,
  type ReactTestRendererJSON,
} from "react-test-renderer";
import type { FrameworkBinding, Globals } from "./harness";

// The 'react' runtime's binding: the real React package, reconciled by the
// real reconciler through react-test-renderer's host config. Hooks, the
// scheduler, effect ordering, batching, cleanup order and unmount semantics
// are React's own — there is nothing modelled here, which is the entire point
// of the runtime. What the host config does *not* provide is a document: the
// tree is React's own JSON, so lesson assertions read text and props rather
// than querying DOM nodes. Exercises that need a document are the planned
// 'dom' runtime's job (docs/SANDBOX.md).

type Element = React.ReactElement;
/** What a lesson may render: an element, or a component to be instantiated. */
type Renderable = Element | React.ComponentType<Record<string, unknown>>;

const asElement = (what: Renderable, props?: Record<string, unknown>): Element =>
  typeof what === "function" ? React.createElement(what, props) : what;

const textOf = (node: ReactTestRendererJSON | string | null | undefined): string => {
  if (node == null) return "";
  if (typeof node === "string") return node;
  return (node.children ?? [])
    .map((c) => textOf(c as ReactTestRendererJSON | string))
    .join("");
};

/** One mounted component under test. Deliberately close to
 * react-test-renderer's own surface — `root` is its test instance, so
 * findByType / findAllByProps and friends are available unwrapped. */
export interface ReactHandle {
  /** All rendered text, concatenated in tree order. */
  text(): string;
  /** react-test-renderer's JSON tree — null before anything mounts. */
  json(): ReactTestRendererJSON | ReactTestRendererJSON[] | null;
  /** Run `fn` inside act(): state updates it triggers are flushed, and
   * effects scheduled by the resulting render run before it resolves.
   * Awaitable, so `await act(async () => ...)` covers timers and promises. */
  act(fn: () => void | Promise<void>): Promise<void>;
  /** Re-render with a new element — a real parent-driven update, not a
   * remount: state and refs survive it. */
  update(what: Renderable, props?: Record<string, unknown>): Promise<void>;
  unmount(): Promise<void>;
  /** The first instance of a host tag or component in the tree — exactly
   * `root.findByType`, which throws when there isn't exactly one. `props` on
   * what it returns is how a lesson fires a handler without a DOM:
   * `find('button').props.onClick()`. */
  find(type: string | React.ComponentType<never>): ReactTestInstance;
  findAll(type: string | React.ComponentType<never>): ReactTestInstance[];
  root: ReactTestInstance;
}

export function reactBinding(): FrameworkBinding {
  let live: ReactTestRenderer[] = [];

  const runAct = async (fn: () => void | Promise<void>): Promise<void> => {
    // act's return value is a thenable in React 18 whether or not the
    // callback was async; awaiting it is what drains effects and timers
    await act(fn as () => void);
  };

  const render = (what: Renderable, props?: Record<string, unknown>): ReactHandle => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(asElement(what, props));
    });
    live.push(renderer);
    return {
      text: () => {
        const json = renderer.toJSON();
        return Array.isArray(json) ? json.map((j) => textOf(j)).join("") : textOf(json);
      },
      json: () => renderer.toJSON(),
      act: runAct,
      update: (next, nextProps) =>
        runAct(() => renderer.update(asElement(next, nextProps))),
      unmount: () => runAct(() => renderer.unmount()),
      find: (type) => renderer.root.findByType(type as React.ElementType),
      findAll: (type) => renderer.root.findAllByType(type as React.ElementType),
      get root() {
        return renderer.root;
      },
    };
  };

  const globals: Globals = { React, render, act: runAct };

  return {
    globals,
    reset() {
      // React 18 refuses to run act() outside a declared test environment,
      // and every run is one
      (
        globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = true;
      for (const r of live) {
        try {
          act(() => r.unmount());
        } catch {
          /* already torn down, or it threw on the way out */
        }
      }
      live = [];
    },
  };
}
