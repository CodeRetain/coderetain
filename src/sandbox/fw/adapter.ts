import {
  RUNTIME_BUDGET_MS,
  type RunResult,
  type RunSpec,
  type RuntimeAdapter,
} from "../runtime";
import type { TsTranspileReply } from "../ts/grade";
import type { FrameworkId, FwPayload } from "./protocol";

// Host side of the 'react' and 'vue' runtimes. Composition again, the way the
// typescript runtime is: transform the submission if the framework needs it,
// then execute it against the real framework in a worker that exists for
// exactly one run.
//
// The worker is disposable because learner code runs in it. A render loop is
// as easy to write as a while loop — `setCount(c => c + 1)` with no dep array
// is the classic — and terminate() is still the only thing that stops one, so
// the framework runtimes keep the sandbox's fresh-worker-per-run discipline
// rather than the compiler worker's keep-it-warm one.
//
// This module must stay free of static framework imports: the store reaches
// it by dynamic import, and React and Vue load only inside fw-worker.

/** What runtime-test rows say when a syntax error blocked execution. */
export const NOT_RUN_SYNTAX_ERRORS = "not run — fix the syntax errors first";

/** Code that will not parse never reaches the runtime: the diagnostics are
 * the result, and every runtime check is reported as not run rather than as
 * failed against a mount that never happened. Shared with the dom adapter,
 * which composes the same transpile step. */
export function refuseTranspile(spec: RunSpec, reply: TsTranspileReply): RunResult {
  const { diagnostics } = reply;
  const error = diagnostics.map((d) => d.formatted).join("\n");
  if (spec.mode === "exec") return { ok: false, logs: [], error, diagnostics };
  return {
    diagnostics,
    results: (spec.tests ?? []).map((t) => ({
      name: t.name,
      pass: false,
      error: NOT_RUN_SYNTAX_ERRORS,
    })),
  };
}

/** The file a named check's own body is transpiled as. Checks are authored,
 * not written by the learner, so this name only ever appears in the message a
 * content bug produces. */
const CHECK_FILE = "check.jsx";

export interface FwAdapterDeps {
  /** JSX and TS syntax out, plain JS in. Absent means the submission is
   * already executable and runs verbatim — which is the vue runtime, whose
   * templates are compiled by Vue itself inside the worker. */
  transpile?(code: string, fileName: string | undefined): Promise<TsTranspileReply>;
  run(payload: FwPayload, signal?: AbortSignal): Promise<RunResult>;
  warm?(): Promise<void>;
  dispose?(): void;
}

const ABORTED: RunResult = { aborted: true };

export class FrameworkAdapter implements RuntimeAdapter {
  constructor(
    readonly id: FrameworkId,
    private deps: FwAdapterDeps,
  ) {}

  async prepare(): Promise<void> {
    await this.deps.warm?.();
  }

  async execute(code: string, spec: RunSpec, signal?: AbortSignal): Promise<RunResult> {
    if (signal?.aborted) return ABORTED;

    let source = code;
    let tests = spec.mode === "tests" ? (spec.tests ?? []) : [];
    // Absent under vue, and an empty list under react on a clean transpile:
    // the editor needs the empty list to clear the markers a previous failing
    // run drew, the same contract the typescript runtime has.
    let diagnostics: RunResult["diagnostics"];

    if (this.deps.transpile) {
      // Every check body goes through the transform too, so a check can be
      // written in the same JSX the item is. They travel together: the
      // compiler worker keys replies by request, so one await covers the lot
      // and a check costs a parse rather than a round trip.
      const transpile = this.deps.transpile;
      const replies = await Promise.all([
        transpile(code, spec.fileName),
        ...tests.map((t) => transpile(t.code, CHECK_FILE)),
      ]);
      if (signal?.aborted) return ABORTED;
      const [submission, ...checks] = replies;
      if (submission.fatal) return { fatal: submission.fatal };
      diagnostics = submission.diagnostics;
      if (submission.code === null) return refuseTranspile(spec, submission);
      source = submission.code;

      // A check that will not compile is an authoring defect, not a learner
      // one, and it must not be reported as a failed check — that would read
      // as the submission's fault. Selftest is where this gets caught.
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
    }

    const payload: FwPayload = {
      mode: spec.mode,
      framework: this.id,
      code: source,
      tests,
    };
    const run = await this.deps.run(payload, signal);
    if (run.aborted) return ABORTED;
    return diagnostics ? { ...run, diagnostics } : run;
  }

  dispose(): void {
    this.deps.dispose?.();
  }
}

/** One run in one worker, terminated on every exit path — timeout, error,
 * withdrawal, or a clean reply. Deliberately a sibling of Sandbox.run rather
 * than a reuse of it: that class is the audited host for /sandbox-worker.js,
 * a classic worker at a fixed path, and this is a Vite-bundled module worker
 * on its own budget. They share a shape, not a lifecycle. */
function runInFreshWorker(payload: FwPayload, signal?: AbortSignal): Promise<RunResult> {
  return new Promise((resolve) => {
    if (typeof Worker === "undefined") {
      resolve({
        fatal: `the ${payload.framework} runtime is unavailable — Web Workers are blocked in this browser`,
      });
      return;
    }
    if (signal?.aborted) {
      resolve(ABORTED);
      return;
    }
    let w: Worker | null = null;
    let done = false;
    let to: ReturnType<typeof setTimeout> | null = null;
    const finish = (r: RunResult) => {
      if (done) return;
      done = true;
      if (to) clearTimeout(to);
      signal?.removeEventListener("abort", onAbort);
      if (w) {
        try {
          w.terminate();
        } catch {
          /* already gone */
        }
      }
      resolve(r);
    };
    const onAbort = () => finish(ABORTED);
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      w = new Worker(new URL("./fw-worker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      finish({
        fatal: `the ${payload.framework} runtime failed to start: ${(e as Error).message}`,
      });
      return;
    }
    to = setTimeout(
      () => finish({ timeout: true }),
      RUNTIME_BUDGET_MS[payload.framework],
    );
    w.onmessage = (ev) => finish(ev.data as RunResult);
    w.onerror = (ev) =>
      finish({
        fatal: `${payload.framework} worker error: ${ev.message || "failed to load"}`,
      });
    try {
      w.postMessage(payload);
    } catch (e) {
      finish({ fatal: (e as Error).message });
    }
  });
}

/**
 * The browser wiring for a framework runtime. React composes the shared
 * compiler worker in front of execution so lessons can be authored in JSX;
 * Vue needs no transform, because its template compiler ships inside the
 * framework worker itself.
 */
export function makeBrowserFrameworkRuntime(id: FrameworkId): RuntimeAdapter {
  if (id !== "react") {
    return new FrameworkAdapter(id, {
      run: runInFreshWorker,
      warm: () =>
        runInFreshWorker({ mode: "exec", framework: id, code: "", tests: [] }).then(
          () => undefined,
        ),
    });
  }

  // the compiler chunk is loaded lazily and shared with the typescript
  // runtime; a react lesson pays for it only if it is the first to ask
  let client: Promise<import("../ts/adapter").TsClient> | null = null;
  const tsClient = () =>
    (client ??= import("../ts/adapter").then((m) => m.acquireTsClient()));

  return new FrameworkAdapter(id, {
    transpile: (code, fileName) => tsClient().then((c) => c.transpile(code, fileName)),
    run: runInFreshWorker,
    // both halves warm together while the learner reads the brief: the
    // compiler chunk is the slow one, the worker boot the visible one
    warm: async () => {
      await Promise.all([
        tsClient().then((c) => c.transpile("", undefined)),
        runInFreshWorker({ mode: "exec", framework: id, code: "", tests: [] }),
      ]);
    },
    dispose: () => void client?.then((c) => c.release()),
  });
}
