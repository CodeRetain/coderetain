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
 * covers the header going missing.
 *
 * In a worker these are configurable properties of a prototype, not of self,
 * so shadowing self alone left the real one a `delete self.fetch` — or a read
 * off the prototype — away. Every prototype that owns one is overwritten too,
 * and the shadows are non-configurable so they can't be deleted. Still
 * writable: a learner's own stand-in assigns the way it always did. */
export function shadowNetworkGlobals(scope: object): void {
  const shadow = { value: undefined, writable: true, configurable: false };
  for (const name of SHADOWED_GLOBALS) {
    for (let p = Object.getPrototypeOf(scope); p; p = Object.getPrototypeOf(p)) {
      if (!Object.prototype.hasOwnProperty.call(p, name)) continue;
      try {
        Object.defineProperty(p, name, shadow);
      } catch {
        /* pinned down on the prototype: the CSP still covers it */
      }
    }
    try {
      Object.defineProperty(scope, name, shadow);
    } catch {
      try {
        (scope as Record<string, unknown>)[name] = undefined;
      } catch {
        /* pinned down: the response-header CSP still covers it */
      }
    }
  }
}
