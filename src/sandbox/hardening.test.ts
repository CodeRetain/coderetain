import { describe, it, expect } from "vitest";
import { WORKER_SRC } from "./worker-src";

// The claims in docs/SANDBOX.md that can be checked without a browser: global
// shadowing and console caps. Timeout and per-run worker recreation are
// host-side (runner.ts) and are exercised in the app, not here.

type Payload = { mode: "exec"; code: string };

interface Sandbox {
  fetch?: unknown;
  XMLHttpRequest?: unknown;
  WebSocket?: unknown;
  importScripts?: unknown;
  indexedDB?: unknown;
}

type Scope = Sandbox & {
  onmessage: null | ((e: { data: Payload }) => void);
  postMessage: (r: unknown) => void;
};

// A stand-in for WorkerGlobalScope that starts out with the networking globals
// present, so shadowing them is an observable change rather than a no-op.
function mkScope(postMessage: (r: unknown) => void): Scope {
  return {
    fetch: () => Promise.resolve(),
    XMLHttpRequest: function XHR() {},
    WebSocket: function WS() {},
    importScripts: () => {},
    indexedDB: {},
    onmessage: null,
    postMessage,
  };
}

function runWorker(
  code: string,
): Promise<{ ok?: boolean; logs?: string[]; error?: string }> {
  return new Promise((resolve) => {
    const scope = mkScope(resolve as (r: unknown) => void);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(scope);
    scope.onmessage!({ data: { mode: "exec", code } });
  });
}

describe("sandbox hardening", () => {
  // Note: challenge code can't be used to probe these under node, because a
  // `new Function` body resolves `self` to node's global rather than to our
  // stand-in scope. Asserting on the scope object is the equivalent check.
  for (const g of [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "importScripts",
    "indexedDB",
  ] as const) {
    it(`shadows ${g} on the worker scope`, () => {
      const scope = mkScope(() => {});
      expect(scope[g]).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      new Function("self", WORKER_SRC)(scope);
      expect(scope[g]).toBeUndefined();
    });
  }

  // Regression: indexedDB and caches are getter-only accessors inherited from
  // WorkerGlobalScope in a real browser. Plain assignment throws under strict
  // mode and silently leaves them reachable, which is exactly what shipped
  // before this test existed.
  it("shadows getter-only globals inherited from the prototype chain", () => {
    const proto = {};
    for (const name of ["indexedDB", "caches"]) {
      Object.defineProperty(proto, name, {
        get: () => ({ real: true }),
        configurable: false,
      });
    }
    const scope = Object.create(proto) as Scope & Record<string, unknown>;
    scope.onmessage = null;
    scope.postMessage = () => {};
    expect(scope.indexedDB).toBeDefined();

    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(scope);

    expect(scope.indexedDB).toBeUndefined();
    expect(scope.caches).toBeUndefined();
  });

  // In a real worker, fetch and indexedDB are configurable properties of a
  // prototype, not of self (Chromium, checked). Shadowing only self's own
  // property left two ways back to the real thing: `delete self.fetch`, and
  // reading it off the prototype and calling it on self.
  it("leaves no way back to a shadowed global: not by delete, not through the prototype", () => {
    const realFetch = () => "the network";
    const proto = {};
    Object.defineProperty(proto, "fetch", {
      value: realFetch,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(proto, "indexedDB", {
      get: () => ({ real: true }),
      configurable: true,
    });
    const scope = Object.create(proto) as Scope & Record<string, unknown>;
    scope.onmessage = null;
    scope.postMessage = () => {};

    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(scope);

    expect(Reflect.deleteProperty(scope, "fetch")).toBe(false);
    expect(Reflect.deleteProperty(scope, "indexedDB")).toBe(false);
    expect(scope.fetch).toBeUndefined();
    expect(scope.indexedDB).toBeUndefined();
    expect((proto as Record<string, unknown>).fetch).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(proto, "indexedDB")?.get).toBeUndefined();
    // a learner's own stand-in still assigns: only the real one is gone
    const mock = () => "a mock";
    scope.fetch = mock;
    expect(scope.fetch).toBe(mock);
  });

  it("caps console output at 500 lines", async () => {
    const r = await runWorker("for (var i = 0; i < 5000; i++) console.log(i)");
    expect(r.logs).toHaveLength(501);
    expect(r.logs![500]).toBe("... output truncated at 500 lines");
  });

  it("truncates a single oversized log line", async () => {
    const r = await runWorker("console.log('x'.repeat(50000))");
    expect(r.logs![0]).toHaveLength(2000 + "... (truncated)".length);
    expect(r.logs![0].endsWith("... (truncated)")).toBe(true);
  });
});
