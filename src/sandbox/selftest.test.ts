import { describe, it, expect } from "vitest";
import { WORKER_SRC } from "./worker-src";
import { CONCEPTS } from "../content/concepts";
import { norm } from "../content/parse";
import type { NamedTest } from "../types";

// Regression net for the whole content set: run the ACTUAL worker source in a
// node-mocked `self`, and assert every stub fails its suite, every solution
// passes, and every predict item's output matches. This is the prototype's
// selfTest, ported to Vitest — the thing that catches content drift after any
// refactor. (Timeout/kill behavior is host-side; it's covered by the e2e run,
// not here — an infinite loop would just hang node.)

type Payload =
  | { mode: "exec"; code: string }
  | { mode: "tests"; code: string; tests: NamedTest[] };

interface WorkerResult {
  ok?: boolean;
  logs?: string[];
  results?: { name: string; pass: boolean }[];
}

function runWorker(payload: Payload): Promise<WorkerResult> {
  return new Promise((resolve) => {
    const self = { onmessage: null as ((e: { data: Payload }) => void) | null, postMessage: resolve };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(self);
    self.onmessage!({ data: payload });
  });
}

describe("content selfTest", () => {
  for (const c of CONCEPTS) {
    for (const itm of [c.intro, ...c.variants]) {
      if (itm.kind === "predict") {
        it(`${itm.key}: predicted output matches`, async () => {
          const r = await runWorker({ mode: "exec", code: itm.code });
          const got = (r.logs || []).map(norm).filter(Boolean);
          expect(got).toEqual(itm.expected.map(norm));
        });
      } else {
        it(`${itm.key}: solution passes, stub fails`, async () => {
          const sol = await runWorker({ mode: "tests", code: itm.solution, tests: itm.tests });
          expect(sol.results && sol.results.length).toBeTruthy();
          expect(sol.results!.every((t) => t.pass)).toBe(true);

          const stub = await runWorker({ mode: "tests", code: itm.stub, tests: itm.tests });
          expect(stub.results!.filter((t) => !t.pass).length).toBeGreaterThan(0);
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
