import type { Payload, RunResult, RunSpec, RuntimeAdapter } from "../runtime";
import type { TsCompileReply } from "./grade";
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

/** What runtime-test rows say when type errors blocked execution. */
export const NOT_RUN_TYPE_ERRORS = "not run — fix the type errors first";

export interface TsAdapterDeps {
  compile(code: string, spec: TsSpec | undefined, fileName: string | undefined): Promise<TsCompileReply>;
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
        return { ok: false, logs: [], error: diagnostics.map((d) => d.formatted).join("\n"), diagnostics };
      }
      const exec = await this.deps.runJs({ mode: "exec", code: reply.emitted ?? "" }, signal);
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
          ...tests.map((t) => ({ name: t.name, pass: false, error: NOT_RUN_TYPE_ERRORS })),
        ],
      };
    }
    const run = await this.deps.runJs({ mode: "tests", code: reply.emitted ?? "", tests }, signal);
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

/**
 * Wire the adapter to the real compiler worker. Unlike the JS sandbox, this
 * worker is kept alive across runs: no learner code ever executes in it, and
 * a fresh boot means re-parsing the whole compiler. A type-check that blows
 * its budget (a runaway recursive type) gets the worker terminated; the next
 * run boots a clean one.
 */
export function makeBrowserTsRuntime(
  runJs: (payload: Payload, signal?: AbortSignal) => Promise<RunResult>,
): RuntimeAdapter {
  let worker: Worker | null = null;
  let seq = 0;
  interface Pending {
    resolve(r: TsCompileReply): void;
    timer: ReturnType<typeof setTimeout>;
  }
  const pending = new Map<number, Pending>();

  const fail = (why: string) => {
    const waiting = [...pending.values()];
    pending.clear();
    if (worker) {
      try {
        worker.terminate();
      } catch {
        /* already gone */
      }
      worker = null;
    }
    for (const p of waiting) {
      clearTimeout(p.timer);
      p.resolve(fatalReply(why));
    }
  };

  const boot = (): Worker => {
    const w = new Worker(new URL("./ts-worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev) => {
      const { seq: id, ...reply } = ev.data as TsCompileReply & { seq: number };
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      clearTimeout(p.timer);
      p.resolve(reply);
    };
    w.onerror = (ev) => fail("TypeScript worker error: " + (ev.message || "failed to load"));
    return w;
  };

  const compile = (code: string, spec: TsSpec | undefined, fileName: string | undefined) =>
    new Promise<TsCompileReply>((resolve) => {
      if (typeof Worker === "undefined") {
        resolve(fatalReply("TypeScript runtime unavailable — Web Workers are blocked in this browser"));
        return;
      }
      if (!worker) {
        try {
          worker = boot();
        } catch (e) {
          resolve(fatalReply("TypeScript worker failed to start: " + (e as Error).message));
          return;
        }
      }
      const id = ++seq;
      const timer = setTimeout(
        () => fail(`type-checking took longer than ${TYPECHECK_TIMEOUT_MS / 1000}s — likely a runaway type; simplify and re-run`),
        TYPECHECK_TIMEOUT_MS,
      );
      pending.set(id, { resolve, timer });
      try {
        worker.postMessage({ seq: id, code, spec, fileName } satisfies TsWorkerRequestShape);
      } catch (e) {
        pending.delete(id);
        clearTimeout(timer);
        resolve(fatalReply("TypeScript worker refused the request: " + (e as Error).message));
      }
    });

  return new TypeScriptAdapter({
    compile,
    runJs,
    dispose: () => {
      if (worker) {
        try {
          worker.terminate();
        } catch {
          /* already gone */
        }
        worker = null;
      }
    },
  });
}

/** Mirror of ts-worker's request type, kept local so this chunk never imports
 * the worker module graph. */
interface TsWorkerRequestShape {
  seq: number;
  code: string;
  spec?: TsSpec;
  fileName?: string;
}
