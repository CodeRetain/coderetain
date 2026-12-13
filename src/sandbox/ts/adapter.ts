import type { Payload, RunResult, RunSpec, RuntimeAdapter } from "../runtime";
import type { TsCompileReply, TsTranspileReply } from "./grade";
import type { TsSpec } from "../../types";

// Host side of the 'typescript' runtime — composition, not compilation. Send
// the code to the compiler for type-level grading; only when it type-checks,
// execute the emitted JS through the ordinary worker-js sandbox with the
// item's tests appended. Both halves are injected functions, so node tests
// run the real compiler in-process against the mocked JS worker while the
// browser gets the real Worker pair (makeBrowserTsRuntime).
//
// This module must stay free of static compiler imports: the store reaches it
// via dynamic import, and the compiler itself loads only inside ts-worker.

/** Budget for one type-check. Generous next to the 2s execution budget: the
 * first compile parses the lib files, and a pathological type can legally be
 * slow before it is declared a runaway. */
export const TYPECHECK_TIMEOUT_MS = 10_000;

/** Budget for a transpile. Far below the type-check's: nothing is resolved,
 * no lib file is parsed, and the only work is a single source file in and
 * plain JS out — a transpile that hangs is a broken worker, not a slow type. */
export const TRANSPILE_TIMEOUT_MS = 5_000;

/** What runtime-test rows say when type errors blocked execution. */
export const NOT_RUN_TYPE_ERRORS = "not run — fix the type errors first";

export interface TsAdapterDeps {
  compile(
    code: string,
    spec: TsSpec | undefined,
    fileName: string | undefined,
  ): Promise<TsCompileReply>;
  runJs(payload: Payload, signal?: AbortSignal): Promise<RunResult>;
  dispose?(): void;
}

const ABORTED: RunResult = { aborted: true };

export class TypeScriptAdapter implements RuntimeAdapter {
  readonly id = "typescript" as const;

  constructor(private deps: TsAdapterDeps) {}

  async prepare(): Promise<void> {
    // one empty compile boots the worker, parses the compiler, and warms the
    // lib cache while the learner is still reading the brief
    await this.deps.compile("", undefined, undefined);
  }

  async execute(code: string, spec: RunSpec, signal?: AbortSignal): Promise<RunResult> {
    if (signal?.aborted) return ABORTED;
    // The compiler worker is deliberately not terminated on withdrawal: no
    // learner code runs in it, and killing it would throw away the parsed
    // compiler and lib cache that every later run depends on. A withdrawn
    // type-check is left to finish into a reply nobody reads; only the
    // execution half, where learner code actually runs, gets terminated.
    const reply = await this.deps.compile(code, spec.ts, spec.fileName);
    if (signal?.aborted) return ABORTED;
    if (reply.fatal) return { fatal: reply.fatal };
    // every non-fatal path carries the diagnostics, clean runs included: an
    // empty list is what clears the editor's markers from the previous run
    const diagnostics = reply.diagnostics;

    if (spec.mode === "exec") {
      if (!reply.typesOk) {
        return {
          ok: false,
          logs: [],
          error: diagnostics.map((d) => d.formatted).join("\n"),
          diagnostics,
        };
      }
      const exec = await this.deps.runJs(
        { mode: "exec", code: reply.emitted ?? "" },
        signal,
      );
      return exec.aborted ? ABORTED : { ...exec, diagnostics };
    }

    const tests = spec.tests ?? [];
    if (!reply.typesOk) {
      // type errors = fail, diagnostics shown; runtime checks are reported
      // as skipped, never executed
      return {
        diagnostics,
        results: [
          ...reply.checks,
          ...tests.map((t) => ({
            name: t.name,
            pass: false,
            error: NOT_RUN_TYPE_ERRORS,
          })),
        ],
      };
    }
    const run = await this.deps.runJs(
      { mode: "tests", code: reply.emitted ?? "", tests },
      signal,
    );
    if (run.aborted) return ABORTED;
    if (run.fatal || run.timeout) return { ...run, diagnostics };
    return { diagnostics, results: [...reply.checks, ...(run.results ?? [])] };
  }

  dispose(): void {
    this.deps.dispose?.();
  }
}

const fatalReply = (fatal: string): TsCompileReply => ({
  fatal,
  diagnostics: [],
  checks: [],
  typesOk: false,
  emitted: null,
});

const fatalTranspile = (fatal: string): TsTranspileReply => ({
  fatal,
  code: null,
  diagnostics: [],
});

/** The compiler worker's two jobs, seen from the main thread. Both the
 * 'typescript' runtime (compile) and the 'react' runtime (transpile) go
 * through one client, so a learner who touches both tracks pays for the
 * compiler chunk once. */
export interface TsClient {
  compile(
    code: string,
    spec: TsSpec | undefined,
    fileName: string | undefined,
  ): Promise<TsCompileReply>;
  transpile(
    code: string,
    fileName: string | undefined,
    guard?: boolean,
  ): Promise<TsTranspileReply>;
  release(): void;
}

/** Mirror of ts-worker's request type, kept local so this chunk never imports
 * the worker module graph. */
interface TsWorkerRequestShape {
  seq: number;
  kind?: "compile" | "transpile";
  code: string;
  spec?: TsSpec;
  fileName?: string;
  guard?: boolean;
}

interface Pending {
  /** Resolve with the reply the worker sent, whatever its shape. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolve(r: any): void;
  /** How this request reports the worker dying under it. */
  fail(why: string): void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * The one live compiler worker. Unlike the JS sandbox, it is kept alive across
 * runs: no learner code ever executes in it, and a fresh boot means re-parsing
 * the whole compiler. A request that blows its budget (a runaway recursive
 * type) gets the worker terminated; the next one boots a clean worker.
 *
 * Held by refcount because two runtimes now share it. Whoever asked for it
 * last turning the lights out on a runtime still using it is the bug this
 * shape exists to prevent.
 */
let shared: { client: TsClient; holders: number } | null = null;

function bootClient(): TsClient {
  let worker: Worker | null = null;
  let seq = 0;
  const pending = new Map<number, Pending>();

  const kill = () => {
    if (!worker) return;
    try {
      worker.terminate();
    } catch {
      /* already gone */
    }
    worker = null;
  };

  const fail = (why: string) => {
    const waiting = [...pending.values()];
    pending.clear();
    kill();
    for (const p of waiting) {
      clearTimeout(p.timer);
      p.fail(why);
    }
  };

  const boot = (): Worker => {
    const w = new Worker(new URL("./ts-worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev) => {
      const { seq: id, ...reply } = ev.data as { seq: number };
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      clearTimeout(p.timer);
      p.resolve(reply);
    };
    w.onerror = (ev) =>
      fail("TypeScript worker error: " + (ev.message || "failed to load"));
    return w;
  };

  /** One request, one reply, with every infrastructure failure funnelled
   * through the caller's own fatal shape. */
  const send = <T>(
    request: Omit<TsWorkerRequestShape, "seq">,
    budgetMs: number,
    overBudget: string,
    onFail: (why: string) => T,
  ): Promise<T> =>
    new Promise<T>((resolve) => {
      if (typeof Worker === "undefined") {
        resolve(
          onFail(
            "TypeScript runtime unavailable — Web Workers are blocked in this browser",
          ),
        );
        return;
      }
      if (!worker) {
        try {
          worker = boot();
        } catch (e) {
          resolve(onFail("TypeScript worker failed to start: " + (e as Error).message));
          return;
        }
      }
      const id = ++seq;
      const timer = setTimeout(() => fail(overBudget), budgetMs);
      pending.set(id, { resolve, fail: (why) => resolve(onFail(why)), timer });
      try {
        worker.postMessage({ seq: id, ...request } satisfies TsWorkerRequestShape);
      } catch (e) {
        pending.delete(id);
        clearTimeout(timer);
        resolve(onFail("TypeScript worker refused the request: " + (e as Error).message));
      }
    });

  return {
    compile: (code, spec, fileName) =>
      send(
        { kind: "compile", code, spec, fileName },
        TYPECHECK_TIMEOUT_MS,
        `type-checking took longer than ${TYPECHECK_TIMEOUT_MS / 1000}s — likely a runaway type; simplify and re-run`,
        fatalReply,
      ),
    transpile: (code, fileName, guard) =>
      send(
        { kind: "transpile", code, fileName, guard },
        TRANSPILE_TIMEOUT_MS,
        `transpiling took longer than ${TRANSPILE_TIMEOUT_MS / 1000}s — the compiler worker is not answering`,
        fatalTranspile,
      ),
    // killing the worker alone would leave whatever was in flight to resolve
    // at its budget, misreported as a runaway compile
    release: () => fail("the TypeScript worker was shut down before it answered"),
  };
}

/** Take a hold on the shared compiler worker. The returned `release` drops
 * this holder's claim; the worker only dies when the last one lets go. */
export function acquireTsClient(): TsClient {
  const entry = shared ?? (shared = { client: bootClient(), holders: 0 });
  entry.holders += 1;
  let released = false;
  return {
    compile: (code, spec, fileName) => entry.client.compile(code, spec, fileName),
    transpile: (code, fileName, guard) => entry.client.transpile(code, fileName, guard),
    release: () => {
      if (released) return;
      released = true;
      entry.holders -= 1;
      if (entry.holders > 0) return;
      entry.client.release();
      if (shared === entry) shared = null;
    },
  };
}

/** Wire the adapter to the real compiler worker. */
export function makeBrowserTsRuntime(
  runJs: (payload: Payload, signal?: AbortSignal) => Promise<RunResult>,
): RuntimeAdapter {
  const client = acquireTsClient();
  return new TypeScriptAdapter({
    compile: client.compile,
    runJs,
    dispose: client.release,
  });
}
