// The network-global shadowing all three workers apply, as a module: the
// harness page is the first host that also needs it under unit test, and a
// page module's top level (listener registration) can't be imported in node.
// The list and the defineProperty-then-assign fallback are the workers'
// verbatim — change one, change all four.

export const SHADOWED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "importScripts",
  "indexedDB",
  "caches",
] as const;

/** Set every network global to undefined on `scope` before any learner code
 * runs. Defense-in-depth: the response-header CSP is the boundary, this
 * covers the header going missing. */
export function shadowNetworkGlobals(scope: object): void {
  for (const name of SHADOWED_GLOBALS) {
    try {
      Object.defineProperty(scope, name, {
        value: undefined,
        writable: true,
        configurable: true,
      });
    } catch {
      try {
        (scope as Record<string, unknown>)[name] = undefined;
      } catch {
        /* pinned down: the response-header CSP still covers it */
      }
    }
  }
}
