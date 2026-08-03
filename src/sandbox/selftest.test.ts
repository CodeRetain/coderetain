import { describe, it, expect } from "vitest";
import { WORKER_SRC } from "./worker-src";
import { CONCEPTS } from "../content/concepts";
import { norm } from "../content/parse";
import type { Payload, RunResult } from "./runtime";
import { TypeScriptAdapter } from "./ts/adapter";
import { gradeTs } from "./ts/grade";

// Regression net for the whole content set: run the ACTUAL worker source in a
// node-mocked `self`, and assert every stub fails its suite, every solution
// passes, and every predict item's output matches. This is the prototype's
// selfTest, ported to Vitest — the thing that catches content drift after any
// refactor. (Timeout/kill behavior is host-side; it's covered by the e2e run,
// not here — an infinite loop would just hang node.)
//
// Items whose concept runs on the 'typescript' runtime are graded through the
// same TypeScriptAdapter production uses — the real compiler in-process, the
// worker source as the executor — so the calibration covers type-level checks
// (diagnostics, inferred types) and the emitted-JS execution both.

function runWorker(payload: Payload): Promise<RunResult> {
  return new Promise((resolve) => {
    const self = {
      onmessage: null as ((e: { data: Payload }) => void) | null,
      postMessage: resolve as (r: unknown) => void,
    };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(self);
    self.onmessage!({ data: payload });
  });
}

const tsRuntime = new TypeScriptAdapter({
  compile: (code, spec, fileName) => Promise.resolve(gradeTs(code, spec, fileName)),
  runJs: runWorker,
});

describe("content selfTest", () => {
  for (const c of CONCEPTS) {
    const onTs = c.meta.runtime === "typescript";
    for (const itm of [c.intro, ...c.variants]) {
      if (itm.kind === "predict") {
        it(`${itm.key}: predicted output matches`, async () => {
          const r = onTs
            ? await tsRuntime.execute(itm.code, { mode: "exec", ts: itm.ts })
            : await runWorker({ mode: "exec", code: itm.code });
          if (onTs) expect(r.error, "predict code must type-check").toBeUndefined();
          const got = (r.logs || []).map(norm).filter(Boolean);
          expect(got).toEqual(itm.expected.map(norm));
        });
      } else if (itm.kind === "compare") {
        // A compare item's claims must be real: both sides execute, and error
        // presence matches the side's `throws` declaration (on the typescript
        // runtime "errors" includes failing to compile). The answer key is
        // structural: exactly one correct option among at least three, unique
        // ids, and an explanation that actually says something.
        it(`${itm.key}: sides behave as declared, answer key well-formed`, async () => {
          for (const side of [itm.a, itm.b]) {
            const r = onTs
              ? await tsRuntime.execute(side.code, { mode: "exec", ts: itm.ts })
              : await runWorker({ mode: "exec", code: side.code });
            const errored = !!r.error || !!r.timeout;
            expect(
              errored,
              `${itm.key} "${side.label}": ${side.throws ? "declared throws but ran clean" : `expected clean, got ${r.error ?? "timeout"}`}`,
            ).toBe(!!side.throws);
          }
          expect(itm.options.length, "at least three options").toBeGreaterThanOrEqual(3);
          expect(new Set(itm.options.map((o) => o.id)).size).toBe(itm.options.length);
          expect(itm.options.filter((o) => o.correct).length, "exactly one correct option").toBe(1);
          expect(itm.explain.paras.length).toBeGreaterThan(0);
        });
      } else {
        it(`${itm.key}: solution passes, stub fails`, async () => {
          const grade = (code: string) =>
            onTs
              ? tsRuntime.execute(code, { mode: "tests", tests: itm.tests, fileName: itm.fileLabel, ts: itm.ts })
              : runWorker({ mode: "tests", code, tests: itm.tests });
          const sol = await grade(itm.solution);
          expect(sol.results && sol.results.length).toBeTruthy();
          const failing = sol.results!.filter((t) => !t.pass);
          expect(failing, failing.map((t) => `${t.name}: ${t.error ?? `${t.actual} ≠ ${t.expected}`}`).join("\n")).toEqual([]);

          const stub = await grade(itm.stub);
          expect(stub.results!.filter((t) => !t.pass).length).toBeGreaterThan(0);

          // A debrief's code claims to be an expert solution — hold it to the
          // same standard as the authored one: the full suite, green.
          if (itm.debrief?.code) {
            const expert = await grade(itm.debrief.code);
            const bad = (expert.results || []).filter((t) => !t.pass);
            expect(
              bad,
              `debrief code must pass: ${bad.map((t) => t.name).join(", ")}`,
            ).toEqual([]);
            expect(expert.results && expert.results.length).toBeTruthy();
          }
        });
      }
    }
  }
});

// Lesson bodies make executable claims too: a reveal block's declared output
// must match real worker execution, and a run block must execute cleanly.
// Same honesty contract as predicts, applied to the reading layer.
interface ExecCheck {
  ok?: boolean;
  error?: string;
  logs?: string[];
}

const hasExecutable = CONCEPTS.some((c) => c.lessonBody.some((b) => b.kind === "reveal" || b.kind === "run"));

describe.runIf(hasExecutable)("lesson-body calibration", () => {
  for (const c of CONCEPTS) {
    const reveals = c.lessonBody.filter((b) => b.kind === "reveal");
    const runs = c.lessonBody.filter((b) => b.kind === "run");
    reveals.forEach((b, i) => {
      it(`${c.track}/${c.id} reveal #${i + 1}: declared output matches`, async () => {
        const r = (await runWorker({ mode: "exec", code: b.code })) as ExecCheck;
        expect(r.error).toBeUndefined();
        const got = (r.logs || []).map(norm).filter(Boolean);
        expect(got).toEqual(b.expected.map(norm));
      });
    });
    runs.forEach((b, i) => {
      it(`${c.track}/${c.id} run #${i + 1}: executes cleanly and logs something`, async () => {
        const r = (await runWorker({ mode: "exec", code: b.code })) as ExecCheck;
        expect(r.error).toBeUndefined();
        expect((r.logs || []).length).toBeGreaterThan(0);
      });
    });
  }
});
