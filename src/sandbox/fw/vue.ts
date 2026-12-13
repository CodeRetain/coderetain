import * as Vue from "@vue/runtime-core";
import { compile } from "@vue/compiler-dom";
import type { FrameworkBinding, Globals } from "./harness";

// The 'vue' runtime's binding: real @vue/runtime-core, which is to say real
// @vue/reactivity — ref, computed, the effect graph, the scheduler's
// microtask batching, nextTick, watcher flush order and component lifecycle
// are Vue's own. Only the *host* is ours: createRenderer is Vue's documented
// seam for targeting something other than the DOM, and this one targets a
// plain node tree. Templates are compiled by the real @vue/compiler-dom, so
// `template:` in a lesson is the compiler learners actually ship with.

interface TestNode {
  kind: "root" | "element" | "text" | "comment";
  tag?: string;
  text?: string;
  props: Record<string, unknown>;
  children: TestNode[];
  parent: TestNode | null;
}

const node = (kind: TestNode["kind"], extra: Partial<TestNode> = {}): TestNode => ({
  kind,
  props: {},
  children: [],
  parent: null,
  ...extra,
});

const detach = (child: TestNode) => {
  const p = child.parent;
  if (!p) return;
  const i = p.children.indexOf(child);
  if (i >= 0) p.children.splice(i, 1);
  child.parent = null;
};

const nodeOps: Vue.RendererOptions<TestNode, TestNode> = {
  createElement: (tag) => node("element", { tag }),
  createText: (text) => node("text", { text }),
  createComment: (text) => node("comment", { text }),
  setText: (n, text) => {
    n.text = text;
  },
  setElementText: (el, text) => {
    for (const c of el.children) c.parent = null;
    el.children = text === "" ? [] : [{ ...node("text", { text }), parent: el }];
  },
  insert: (child, parent, anchor) => {
    detach(child);
    child.parent = parent;
    const at = anchor ? parent.children.indexOf(anchor) : -1;
    if (at < 0) parent.children.push(child);
    else parent.children.splice(at, 0, child);
  },
  remove: detach,
  patchProp: (el, key, _prev, next) => {
    if (next === null || next === undefined) delete el.props[key];
    else el.props[key] = next;
  },
  parentNode: (n) => n.parent,
  nextSibling: (n) =>
    n.parent ? (n.parent.children[n.parent.children.indexOf(n) + 1] ?? null) : null,
};

// Vue has already normalized `:style` to a string or one merged object by the
// time it reaches patchProp, but it leaves null and undefined entries in place:
// its DOM renderer is what skips them, so this has to as well.
const styleText = (v: unknown): string =>
  typeof v === "string"
    ? v
    : Object.entries(v as Record<string, unknown>)
        .filter(([, val]) => val !== null && val !== undefined)
        .map(([k, val]) => `${k}: ${String(val)}`)
        .join("; ");

/** Attributes, the way a lesson would read them back: event handlers and
 * absent values are skipped, style objects render the way Vue writes them. */
const attrs = (props: Record<string, unknown>): string =>
  Object.entries(props)
    .filter(
      ([k, v]) =>
        !k.startsWith("on") &&
        typeof v !== "function" &&
        v !== false &&
        v !== null &&
        v !== undefined,
    )
    .map(
      ([k, v]) =>
        ` ${k}="${k === "style" && typeof v === "object" ? styleText(v) : String(v)}"`,
    )
    .join("");

const html = (n: TestNode): string => {
  if (n.kind === "text") return n.text ?? "";
  if (n.kind === "comment") return `<!--${n.text ?? ""}-->`;
  const inside = n.children.map(html).join("");
  if (n.kind === "root") return inside;
  return `<${n.tag}${attrs(n.props)}>${inside}</${n.tag}>`;
};

const text = (n: TestNode): string =>
  n.kind === "text"
    ? (n.text ?? "")
    : n.kind === "comment"
      ? ""
      : n.children.map(text).join("");

/** One mounted component. `vm` is Vue's own instance proxy: refs returned
 * from setup are readable and writable on it exactly as a template sees
 * them, so a lesson can drive state and await nextTick. */
export interface VueHandle {
  /** The rendered tree serialized as markup. */
  html(): string;
  /** Text content only, comments and attributes dropped. */
  text(): string;
  unmount(): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vm: any;
}

/** The Vue surface a lesson gets by name. Anything not on this list is
 * reachable through the `Vue` namespace global, which is the whole module. */
const API = [
  "ref",
  "shallowRef",
  "isRef",
  "unref",
  "toRef",
  "toRefs",
  "toValue",
  "toRaw",
  "triggerRef",
  "customRef",
  "reactive",
  "shallowReactive",
  "readonly",
  "shallowReadonly",
  "isReactive",
  "isReadonly",
  "isProxy",
  "markRaw",
  "computed",
  "watch",
  "watchEffect",
  "watchPostEffect",
  "watchSyncEffect",
  "effectScope",
  "getCurrentScope",
  "onScopeDispose",
  "nextTick",
  "h",
  "defineComponent",
  "createTextVNode",
  "Fragment",
  "mergeProps",
  "useAttrs",
  "useSlots",
  "onBeforeMount",
  "onMounted",
  "onBeforeUpdate",
  "onUpdated",
  "onBeforeUnmount",
  "onUnmounted",
  "onErrorCaptured",
  "provide",
  "inject",
  "getCurrentInstance",
] as const;

/** Names on API that this Vue build does not export. Empty on a healthy
 * build; a test asserts it, so a Vue upgrade that renames one fails loudly
 * instead of handing lessons an undefined global. */
export const missingApi = (): string[] =>
  API.filter((n) => (Vue as unknown as Globals)[n] === undefined);

let compilerRegistered = false;

export function vueBinding(): FrameworkBinding {
  if (!compilerRegistered) {
    // the real template compiler, wired into runtime-core the same way the
    // full `vue` build wires it — `template:` in a lesson goes through it
    Vue.registerRuntimeCompiler((template: unknown) => {
      const src = typeof template === "string" ? template : String(template);
      const { code } = compile(src.trim(), {
        mode: "function",
        prefixIdentifiers: true,
        hoistStatic: false,
      });
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      return new Function("Vue", code)(Vue);
    });
    compilerRegistered = true;
  }

  const { createApp } = Vue.createRenderer<TestNode, TestNode>(nodeOps);
  let live: Array<{ app: Vue.App<TestNode>; root: TestNode }> = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mount = (component: any, props?: Record<string, unknown>): VueHandle => {
    const root = node("root");
    const app = createApp(component, props);
    const vm = app.mount(root);
    live.push({ app, root });
    return {
      html: () => html(root),
      text: () => text(root),
      unmount: () => app.unmount(),
      vm,
    };
  };

  const globals: Globals = { Vue, mount };
  for (const name of API) globals[name] = (Vue as unknown as Globals)[name];

  return {
    globals,
    reset() {
      for (const { app } of live) {
        try {
          app.unmount();
        } catch {
          /* already unmounted, or a lifecycle hook threw on the way out */
        }
      }
      live = [];
    },
  };
}
