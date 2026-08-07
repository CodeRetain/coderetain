import { runHarness } from "../fw/harness";
import { domBinding } from "./binding";
import { DOM_MSG, DOM_REPLY, type DomRequest } from "./protocol";
import { shadowNetworkGlobals } from "./shadow";

// Iframe-side entry of the dom runtime, built by Vite as its own chunk and
// wrapped in /dom-harness-<hash>.html by the domHarnessFile plugin. Learner
// code executes here — in a page rather than a worker, because real layout is
// the entire reason this runtime exists — so the page is disposable: the host
// creates a fresh iframe per run and removes it on every exit path. What a
// worker gets from terminate(), this page gets from the loop-guard transform
// (injected at transpile time; see grade.ts) plus the host's watchdog.
//
// The harness itself is imported, not ported: fw/harness is a module, and the
// port-vs-reuse constraint was specific to the ES5 WORKER_SRC string. Imports
// are static only — this page's CSP allows fetching its own script chunk and
// nothing else, the same single-file discipline as fw-worker.
//
// The global shadowing below is the defense-in-depth all three workers use;
// nothing in a dom exercise needs the network, and challenge code must not be
// able to reach it even if a response header goes missing.

shadowNetworkGlobals(self);

const binding = domBinding();

const isRequest = (d: unknown): d is DomRequest =>
  typeof d === "object" && d !== null && (d as { type?: unknown }).type === DOM_MSG;

window.addEventListener("message", (e: MessageEvent) => {
  // same-origin parent only: the CSP's frame-ancestors already enforces who
  // may embed this page, and the origin + source checks enforce who may run
  // code in it
  if (e.origin !== location.origin) return;
  if (e.source !== window.parent) return;
  if (!isRequest(e.data)) return;
  // runHarness never rejects — a broken binding comes back as a failed run
  void runHarness(e.data.payload, binding).then((result) => {
    window.parent.postMessage({ type: DOM_REPLY, result }, location.origin);
  });
});
