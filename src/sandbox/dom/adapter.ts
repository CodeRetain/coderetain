import {
  RUNTIME_BUDGET_MS,
  type RunResult,
  type RunSpec,
  type RuntimeAdapter,
} from "../runtime";
import type { TsTranspileReply } from "../ts/grade";
import { refuseTranspile } from "../fw/adapter";
import {
  DOM_HARNESS_PATH,
  DOM_MSG,
  DOM_REPLY,
  type DomPayload,
  type DomRequest,
} from "./protocol";

// Host side of the 'dom' runtime. Composition, the way the framework runtimes
// are: transpile the submission — with the loop-guard transform, which is
// this runtime's substitute for worker.terminate() — then execute it in a
// same-origin harness iframe that exists for exactly one run.
//
// An iframe rather than a worker because a worker has no DOM, and rather than
// jsdom because jsdom is a model again — the exact thing this project's
// runtimes exist to refuse. A same-origin iframe shares the main thread, so
// termination is three layers shipped together: the injected deadline checks
// (sync loops), the parent watchdog below (async runaways), and removal of
// the iframe on every exit path. See docs/SANDBOX.md.
//
// This module must stay free of static harness imports: the store reaches it
// by dynamic import, and the harness page loads only inside the iframe.

/** The file a named check's own body is transpiled as. Checks are authored,
 * not written by the learner, so this name only ever appears in the message a
 * content bug produces. */
const CHECK_FILE = "check.js";

export interface DomAdapterDeps {
  /** TS syntax out, guarded plain JS in — the loop-guard flag is the caller's
   * (makeBrowserDomRuntime passes true; tests may not). */
  transpile(code: string, fileName: string | undefined): Promise<TsTranspileReply>;
  run(payload: DomPayload, signal?: AbortSignal): Promise<RunResult>;
  warm?(): Promise<void>;
  dispose?(): void;
}

const ABORTED: RunResult = { aborted: true };

export class DomAdapter implements RuntimeAdapter {
  readonly id = "dom" as const;

  constructor(private deps: DomAdapterDeps) {}

  async prepare(): Promise<void> {
    await this.deps.warm?.();
  }

  async execute(code: string, spec: RunSpec, signal?: AbortSignal): Promise<RunResult> {
    if (signal?.aborted) return ABORTED;

    // Submission and every check body travel through the transform together —
    // check bodies contain loops too, and the deadline has to bind all the
    // code the invoke runs, not just the learner's half.
    let tests = spec.mode === "tests" ? (spec.tests ?? []) : [];
    const replies = await Promise.all([
      this.deps.transpile(code, spec.fileName),
      ...tests.map((t) => this.deps.transpile(t.code, CHECK_FILE)),
    ]);
    if (signal?.aborted) return ABORTED;
    const [submission, ...checks] = replies;
    if (submission.fatal) return { fatal: submission.fatal };
    const diagnostics = submission.diagnostics;
    if (submission.code === null) return refuseTranspile(spec, submission);

    const brokenAt = checks.findIndex((c) => c.code === null);
    if (brokenAt >= 0) {
      const why =
        checks[brokenAt].fatal ??
        checks[brokenAt].diagnostics.map((d) => d.formatted).join("\n");
      return {
        fatal: `the check "${tests[brokenAt].name}" could not be compiled: ${why}`,
      };
    }
    tests = tests.map((t, i) => ({ name: t.name, code: checks[i].code as string }));

    const run = await this.deps.run(
      { mode: spec.mode, code: submission.code, tests },
      signal,
    );
    if (run.aborted) return ABORTED;
    return { ...run, diagnostics };
  }

  dispose(): void {
    this.deps.dispose?.();
  }
}

/**
 * One run in one iframe, removed on every exit path — timeout, error,
 * withdrawal, or a clean reply: the finish() discipline of runInFreshWorker.
 * The iframe sits off-viewport at a fixed 800×600 inside an aria-hidden
 * container — not display:none, because real layout is the entire reason this
 * runtime exists: getComputedStyle, offset metrics, and flex/grid resolution
 * all want a laid-out document, and items pin that viewport in their prose
 * where it matters.
 *
 * The watchdog here is for async runaways (timer and promise storms); a
 * synchronous loop blocks this very thread, and the injected deadline checks
 * are what stop it — see the loop-guard transform in ts/grade.ts.
 */
export function runInFreshIframe(
  payload: DomPayload,
  signal?: AbortSignal,
): Promise<RunResult> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve({ fatal: "the dom runtime is unavailable — no document to host it" });
      return;
    }
    if (signal?.aborted) {
      resolve(ABORTED);
      return;
    }
    let done = false;
    let to: ReturnType<typeof setTimeout> | null = null;
    const container = document.createElement("div");
    container.setAttribute("aria-hidden", "true");
    container.style.cssText =
      "position:fixed;left:-10000px;top:0;width:800px;height:600px;overflow:hidden;";
    const iframe = document.createElement("iframe");
    iframe.width = "800";
    iframe.height = "600";
    iframe.style.cssText = "width:800px;height:600px;border:0;";
    iframe.src = DOM_HARNESS_PATH;

    const finish = (r: RunResult) => {
      if (done) return;
      done = true;
      if (to) clearTimeout(to);
      signal?.removeEventListener("abort", onAbort);
      window.removeEventListener("message", onMessage);
      container.remove();
      resolve(r);
    };
    const onAbort = () => finish(ABORTED);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      if (e.source !== iframe.contentWindow) return;
      const d = e.data as { type?: unknown; result?: unknown };
      if (!d || d.type !== DOM_REPLY) return;
      finish(d.result as RunResult);
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    window.addEventListener("message", onMessage);
    // the budget covers the page boot the way the framework budget covers the
    // worker's framework boot
    to = setTimeout(() => finish({ timeout: true }), RUNTIME_BUDGET_MS.dom);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.postMessage(
          { type: DOM_MSG, payload } satisfies DomRequest,
          location.origin,
        );
      } catch (e) {
        finish({ fatal: (e as Error).message });
      }
    };
    iframe.onerror = () => finish({ fatal: "the dom harness page failed to load" });
    container.appendChild(iframe);
    document.body.appendChild(container);
  });
}

/**
 * The browser wiring for the dom runtime: the shared compiler worker in front
 * — every transpile carries the loop guard — and a fresh harness iframe per
 * run behind. prepare() warms the compiler chunk and runs one
 * create-message-destroy iframe cycle, so the first graded run pays neither
 * cold start.
 */
export function makeBrowserDomRuntime(): RuntimeAdapter {
  let client: Promise<import("../ts/adapter").TsClient> | null = null;
  const tsClient = () =>
    (client ??= import("../ts/adapter").then((m) => m.acquireTsClient()));

  return new DomAdapter({
    transpile: (code, fileName) =>
      tsClient().then((c) => c.transpile(code, fileName, true)),
    run: runInFreshIframe,
    warm: async () => {
      await Promise.all([
        tsClient().then((c) => c.transpile("", undefined, true)),
        runInFreshIframe({ mode: "exec", code: "", tests: [] }).then(() => undefined),
      ]);
    },
    dispose: () => void client?.then((c) => c.release()),
  });
}
