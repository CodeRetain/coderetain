import type { CodeDiagnostic, NamedTest, RuntimeId, TestResult, TsSpec } from "../types";

// The grading protocol every runtime implements. The store grades items only
// through this interface; which adapter an item gets is named by its concept's
// meta.runtime. 'worker-js' is the original sandbox (runner.ts) behind a thin
// wrapper; 'typescript' type-checks in a compiler worker and executes the
// emitted JS back through the same sandbox (sandbox/ts/). The planned 'dom',
// 'react', and 'vue' adapters are sketched in docs/SANDBOX.md.
//
// Lesson snippets (run/reveal blocks, the concept example) are outside the
// protocol on purpose: they are authored JS and always execute in worker-js.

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
 */
export interface RunResult {
  ok?: boolean;
  logs?: string[];
  error?: string;
  results?: TestResult[];
  timeout?: boolean;
  fatal?: string;
  diagnostics?: CodeDiagnostic[];
}

export interface RuntimeAdapter {
  readonly id: RuntimeId;
  /** Warm whatever the runtime needs (compiler chunk, worker boot). Optional
   * to call — execute() must self-prepare — but calling it while the learner
   * reads the brief hides the cold start. */
  prepare(): Promise<void>;
  execute(code: string, spec: RunSpec): Promise<RunResult>;
  dispose(): void;
}

/** The slice of the worker-js sandbox the adapters (and store tests) consume. */
export interface JsRunner {
  run(payload: Payload, timeoutMs?: number): Promise<RunResult>;
}

/** The original sandbox behind the adapter protocol. Grading behavior is the
 * sandbox's own, untouched: payloads and results pass through unchanged. */
export class WorkerJsAdapter implements RuntimeAdapter {
  readonly id = "worker-js" as const;

  constructor(private sandbox: JsRunner) {}

  async prepare(): Promise<void> {
    // a fresh Worker is created per run by design — nothing to warm
  }

  execute(code: string, spec: RunSpec): Promise<RunResult> {
    return spec.mode === "tests"
      ? this.sandbox.run({ mode: "tests", code, tests: spec.tests ?? [] })
      : this.sandbox.run({ mode: "exec", code });
  }

  dispose(): void {
    // the sandbox's lifecycle belongs to its owner (the store)
  }
}
