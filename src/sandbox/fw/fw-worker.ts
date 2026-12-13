import { runFramework } from "./run";
import type { FwPayload } from "./protocol";

// Browser shell of the framework runtimes, built by Vite as its own chunk
// (dist/fw-worker-<hash>.js) that only loads when a react- or vue-runtime
// item is graded. Learner code executes here, so unlike the TypeScript
// compiler worker this one is disposable: the host creates a fresh Worker per
// run and terminates it on every exit path, which is the only thing that
// reliably stops an infinite render loop. Its deploy CSP mirrors
// /sandbox-worker.js — `default-src 'none'` plus `script-src 'unsafe-eval'`,
// because grading runs on new Function and Vue's template compiler emits
// render functions the same way.
//
// The global shadowing below is the same defense-in-depth both other workers
// use: neither framework needs the network, and challenge code must not be
// able to reach it even if a response header goes missing.

(function shadow() {
  const blocked = [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "EventSource",
    "importScripts",
    "indexedDB",
    "caches",
  ];
  // see dom/shadow.ts: the prototypes that own one are overwritten too, and
  // non-configurable, so neither delete nor a prototype read restores it
  const shadow = { value: undefined, writable: true, configurable: false };
  for (const name of blocked) {
    for (let p = Object.getPrototypeOf(self); p; p = Object.getPrototypeOf(p)) {
      if (!Object.prototype.hasOwnProperty.call(p, name)) continue;
      try {
        Object.defineProperty(p, name, shadow);
      } catch {
        /* pinned down on the prototype: the CSP still covers it */
      }
    }
    try {
      Object.defineProperty(self, name, shadow);
    } catch {
      try {
        (self as unknown as Record<string, unknown>)[name] = undefined;
      } catch {
        /* pinned down: the response-header CSP still covers it */
      }
    }
  }
})();

const ctx = self as unknown as {
  onmessage: ((e: { data: FwPayload }) => void) | null;
  postMessage(v: unknown): void;
};

ctx.onmessage = (e) => {
  // runFramework never rejects — a broken framework comes back as `fatal`
  void runFramework(e.data).then((r) => ctx.postMessage(r));
};
