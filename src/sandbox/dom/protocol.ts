import type { NamedTest } from "../../types";

// Wire shape of the dom runtime, kept in its own module so the adapter (main
// thread) and the harness page (iframe) can both name it without either
// pulling the other's module graph in — the same arrangement fw/protocol.ts
// has. The payload is the framework shape minus `framework`: there is exactly
// one dom harness, and the page it loads in is the thing being provided.

export type DomPayload = {
  mode: "exec" | "tests";
  code: string;
  tests: NamedTest[];
};

/** The host → iframe message carries the payload; the iframe → host reply is
 * a RunResult. Both sides check `origin` and tag the message so an unrelated
 * postMessage (devtools, extensions) is never mistaken for a run. */
export const DOM_MSG = "cr-dom-run" as const;
export const DOM_REPLY = "cr-dom-result" as const;

export type DomRequest = { type: typeof DOM_MSG; payload: DomPayload };
export type DomReply = { type: typeof DOM_REPLY; result: unknown };

/**
 * Where the harness page is served from. The literal is a build-time
 * placeholder: the domHarnessFile plugin in vite.config.ts rewrites it to the
 * emitted `/dom-harness-<hash>.html` on build and to `/dom-harness.html` in
 * dev, the same way the worker chunks get their hashed names — a page has no
 * `new URL(..., import.meta.url)` equivalent for Vite to rewrite.
 */
export const DOM_HARNESS_PATH = "__CR_DOM_HARNESS_HTML__";
