import type { CodeDiagnostic, NamedTest, RuntimeId, TestResult, TsSpec } from "../types";

// The grading protocol every runtime implements. The store grades items only
// through this interface; which adapter an item gets is named by its concept's
// meta.runtime. 'worker-js' is the original sandbox (runner.ts) behind a thin
// wrapper; 'typescript' type-checks in a compiler worker and executes the
// emitted JS back through the same sandbox (sandbox/ts/); 'react' and 'vue'
// execute against the real framework in a disposable framework worker
// (sandbox/fw/); 'dom' executes in a disposable same-origin harness iframe
// with a real document and real layout (sandbox/dom/).
//
// Lesson snippets (run/reveal blocks, the concept example) execute on the
// runtime snippetRuntime() names — the concept's own environment, except for
// 'typescript', whose snippets are deliberately loose JS.

/**
 * How long one run gets before the runtime is terminated under it, per
 * runtime. Two seconds is the JS sandbox's own budget and the number the
 * whole design is documented against; the framework runtimes get four
 * because their worker boots React or Vue before the first line of learner
 * code runs. What the budget is for does not change: a render loop is as easy
 * to write as a while loop, and terminate() is still the only thing that
 * stops either.
 */
export const RUNTIME_BUDGET_MS: Record<RuntimeId, number> = {
  "worker-js": 2000,
  typescript: 2000,
  react: 4000,
  vue: 4000,
  // the harness iframe parses a document and resolves real layout before the
  // first line of learner code runs — the framework runtimes' argument, and
  // their number
  dom: 4000,
};

/**
 * Where a concept's lesson snippets execute — run and reveal blocks, and the
 * concept example.
 *
 * A snippet is an authored illustration, not a submission, so it wants the
 * runtime's *environment* and not its *grading*. The framework runtimes are
 * an environment: React or Vue in scope is the whole difference, and a React
 * lesson demonstrating a stale closure should be demonstrating React's, and a
 * DOM lesson demonstrates the DOM. The typescript runtime is a gate instead —
 * it executes the same JS the sandbox would, having first refused to run
 * anything that fails to type-check, and TypeScript lesson snippets are
 * deliberately loose JS that never claimed to. So they stay where they have
 * always run.
 */
export const snippetRuntime = (id: RuntimeId): RuntimeId =>
  id === "typescript" ? "worker-js" : id;

/** The wire shape the worker-js sandbox accepts (see runner.ts / worker-src). */
export type ExecPayload = { mode: "exec"; code: string };
export type TestsPayload = { mode: "tests"; code: string; tests: NamedTest[] };
export type Payload = ExecPayload | TestsPayload;

/** What one graded run needs beyond the learner's code. `exec` runs the code
 * and captures console output (predict items, snippets); `tests` appends each
 * named check after the code and grades it (editor items). */
export interface RunSpec {
  mode: "exec" | "tests";
  tests?: NamedTest[];
  /** The filename diagnostics cite ('typescript' runtime); default main.ts. */
  fileName?: string;
  /** Compiler flags + type-level checks ('typescript' runtime). */
  ts?: TsSpec;
}

/**
 * The normalized result every adapter resolves with — never rejects.
 * `fatal` is an infrastructure failure (workers blocked, chunk failed to
 * load); `timeout` means execution was terminated at its budget; `results`
 * carries per-check outcomes in tests mode (type-level checks first for the
 * typescript runtime); `ok`/`logs`/`error` describe an exec-mode run.
 * `diagnostics` is what a compiling runtime found in the learner's own file —
 * absent under worker-js, empty when the code compiled clean. The editor draws
 * it inline; the dock prints it inside the failing type-check row.
 * `aborted` means the caller withdrew the request before it finished: nothing
 * was measured and nothing may be written from it.
 */
export interface RunResult {
  ok?: boolean;
  logs?: string[];
  error?: string;
  results?: TestResult[];
  timeout?: boolean;
  fatal?: string;
  diagnostics?: CodeDiagnostic[];
  aborted?: boolean;
}

export interface RuntimeAdapter {
  readonly id: RuntimeId;
  /** Warm whatever the runtime needs (compiler chunk, worker boot). Optional
   * to call — execute() must self-prepare — but calling it while the learner
   * reads the brief hides the cold start. */
  prepare(): Promise<void>;
  /**
   * Grade one submission. `signal` withdraws the request: the adapter stops
   * as soon as it can, kills any worker it owns outright, and resolves
   * `{ aborted: true }`. It never rejects and never leaves a worker running.
   *
   * Withdrawal exists because a submission can outlive the item that issued
   * it — navigate mid-run and the result belongs to nothing. The store
   * discards stale results by run identity regardless; the signal is what
   * stops the work itself, which matters more the longer a runtime takes.
   */
  execute(code: string, spec: RunSpec, signal?: AbortSignal): Promise<RunResult>;
  dispose(): void;
}

/** The slice of the worker-js sandbox the adapters (and store tests) consume. */
export interface JsRunner {
  run(payload: Payload, timeoutMs?: number, signal?: AbortSignal): Promise<RunResult>;
}

/** The original sandbox behind the adapter protocol. Grading behavior is the
 * sandbox's own, untouched: payloads and results pass through unchanged. */
export class WorkerJsAdapter implements RuntimeAdapter {
  readonly id = "worker-js" as const;

  constructor(private sandbox: JsRunner) {}

  async prepare(): Promise<void> {
    // a fresh Worker is created per run by design — nothing to warm
  }

  execute(code: string, spec: RunSpec, signal?: AbortSignal): Promise<RunResult> {
    const payload: Payload =
      spec.mode === "tests"
        ? { mode: "tests", code, tests: spec.tests ?? [] }
        : { mode: "exec", code };
    return this.sandbox.run(payload, undefined, signal);
  }

  dispose(): void {
    // the sandbox's lifecycle belongs to its owner (the store)
  }
}
