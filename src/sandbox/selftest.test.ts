import { describe, it, expect } from "vitest";
import { WORKER_SRC } from "./worker-src";
import { CONCEPTS } from "../content/concepts";
import { norm } from "../content/parse";
import { isShown, sceneStates, sceneText } from "../lib/scene";
import { laneStates, laneText, queueCode, traceLogs, walkQueue } from "../lib/trace";
import type { Payload, RunResult, RuntimeAdapter } from "./runtime";
import { WorkerJsAdapter, snippetRuntime } from "./runtime";
import { TypeScriptAdapter } from "./ts/adapter";
import { gradeTs, transpileTsx } from "./ts/grade";
import { FrameworkAdapter } from "./fw/adapter";
import { runFramework } from "./fw/run";
import type { QueueCall, QueueForm, RuntimeId } from "../types";

// Regression net for the whole content set: run the ACTUAL worker source in a
// node-mocked `self`, and assert every stub fails its suite, every solution
// passes, and every predict item's output matches. This is the prototype's
// selfTest, ported to Vitest — the thing that catches content drift after any
// refactor. (Timeout/kill behavior is host-side; it's covered by the e2e run,
// not here — an infinite loop would just hang node.)
//
// Every item is graded through the same adapter production uses, in-process:
// the real compiler for 'typescript' (so the calibration covers type-level
// checks and the emitted-JS execution both) and the real React and Vue for
// 'react' and 'vue' (so a predict's expected output is what the framework
// actually prints, not what a model of it would). Only the Worker boundary is
// absent, and no grading decision lives there.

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

const RUNTIMES: Record<RuntimeId, RuntimeAdapter> = {
  "worker-js": new WorkerJsAdapter({ run: runWorker }),
  typescript: new TypeScriptAdapter({
    compile: (code, spec, fileName) => Promise.resolve(gradeTs(code, spec, fileName)),
    runJs: runWorker,
  }),
  react: new FrameworkAdapter("react", {
    transpile: (code, fileName) => Promise.resolve(transpileTsx(code, fileName)),
    run: runFramework,
  }),
  vue: new FrameworkAdapter("vue", { run: runFramework }),
  // The dom runtime cannot be calibrated here: node has no real layout, and a
  // jsdom stand-in would calibrate content against a model while production
  // grades against the real thing — the drift this file exists to refuse. The
  // calibration truth for dom items is e2e/dom-calibration.spec.ts, which
  // drives every dom-runtime concept through the real harness page in real
  // browsers. Reaching this adapter from a node test is a wiring bug.
  dom: {
    id: "dom",
    prepare: () => Promise.resolve(),
    execute: () =>
      Promise.reject(
        new Error(
          "dom items are calibrated in e2e/dom-calibration.spec.ts — node has no layout",
        ),
      ),
    dispose: () => {},
  },
};

/** Runtimes that transform the source before running it — where an `error` on
 * a predict means the item never compiled, which is always a content bug. */
const compiles = (id: RuntimeId) => id === "typescript" || id === "react";

describe("content selfTest", () => {
  for (const c of CONCEPTS) {
    const runtime = RUNTIMES[c.meta.runtime];
    for (const itm of [c.intro, ...c.variants]) {
      if (itm.kind === "predict") {
        it(`${itm.key}: predicted output matches`, async () => {
          // no fileName: a predict's label ('read-only') names a pane, not a file
          const r = await runtime.execute(itm.code, { mode: "exec", ts: itm.ts });
          if (compiles(c.meta.runtime))
            expect(r.error, "predict code must compile").toBeUndefined();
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
            // no fileName for the same reason predicts pass none: a side is a
            // read-only pane, not the learner's file
            const r = await runtime.execute(side.code, { mode: "exec", ts: itm.ts });
            const errored = !!r.error || !!r.timeout;
            expect(
              errored,
              `${itm.key} "${side.label}": ${side.throws ? "declared throws but ran clean" : `expected clean, got ${r.error ?? "timeout"}`}`,
            ).toBe(!!side.throws);
          }
          expect(itm.options.length, "at least three options").toBeGreaterThanOrEqual(3);
          expect(new Set(itm.options.map((o) => o.id)).size).toBe(itm.options.length);
          expect(
            itm.options.filter((o) => o.correct).length,
            "exactly one correct option",
          ).toBe(1);
          expect(itm.explain.paras.length).toBeGreaterThan(0);
        });
      } else {
        it(`${itm.key}: solution passes, stub fails`, async () => {
          const grade = (code: string) =>
            runtime.execute(code, {
              mode: "tests",
              tests: itm.tests,
              fileName: itm.fileLabel,
              ts: itm.ts,
            });
          const sol = await grade(itm.solution);
          expect(sol.results && sol.results.length).toBeTruthy();
          const failing = sol.results!.filter((t) => !t.pass);
          expect(
            failing,
            failing
              .map((t) => `${t.name}: ${t.error ?? `${t.actual} ≠ ${t.expected}`}`)
              .join("\n"),
          ).toEqual([]);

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

// Lesson bodies make executable claims too: a declared output, on a reveal
// block or a callout, must match real execution, and a run block must execute
// cleanly. Same honesty contract as predicts, applied to the reading layer —
// and on the same runtime the store runs lesson snippets on, so a React
// lesson's demonstration is React's answer.
type Revealed = { code: string; expected: string[] };
const revealsOf = (c: (typeof CONCEPTS)[number]): Revealed[] =>
  c.lessonBody.flatMap((b): Revealed[] => {
    if (b.kind === "reveal") return [b];
    if (b.kind === "callout" && b.code && b.expected)
      return [{ code: b.code, expected: b.expected }];
    return [];
  });

const hasExecutable = CONCEPTS.some(
  (c) => revealsOf(c).length > 0 || c.lessonBody.some((b) => b.kind === "run"),
);

describe.runIf(hasExecutable)("lesson-body calibration", () => {
  for (const c of CONCEPTS) {
    const runtime = RUNTIMES[snippetRuntime(c.meta.runtime)];
    const reveals = revealsOf(c);
    const runs = c.lessonBody.filter((b) => b.kind === "run");
    reveals.forEach((b, i) => {
      it(`${c.track}/${c.id} reveal #${i + 1}: declared output matches`, async () => {
        const r = await runtime.execute(b.code, { mode: "exec" });
        expect(r.error).toBeUndefined();
        const got = (r.logs || []).map(norm).filter(Boolean);
        expect(got).toEqual(b.expected.map(norm));
      });
    });
    runs.forEach((b, i) => {
      it(`${c.track}/${c.id} run #${i + 1}: executes cleanly and logs something`, async () => {
        const r = await runtime.execute(b.code, { mode: "exec" });
        expect(r.error).toBeUndefined();
        expect((r.logs || []).length).toBeGreaterThan(0);
      });
    });
  }
});

// A trace claims more than its output: what each panel holds at each step. Its
// probe is the same component reporting those values from inside, so a trace
// that ends in the right place but is wrong in the middle fails here.
describe("lesson trace calibration", () => {
  const traces = CONCEPTS.flatMap((c) =>
    c.lessonBody.flatMap((b, i) =>
      b.kind === "trace"
        ? [{ where: `${c.id}.lesson[${i}]`, b, runtime: snippetRuntime(c.meta.runtime) }]
        : [],
    ),
  );
  it.each(traces)("$where: logs what its steps log", async ({ b, runtime }) => {
    const r = await RUNTIMES[runtime].execute(`${b.code}\n${b.harness}`, {
      mode: "exec",
    });
    expect(r.error).toBeUndefined();
    expect((r.logs || []).map(norm)).toEqual(traceLogs(b).map(norm));
  });

  it.each(traces)("$where: every reported panel is right", async ({ b, runtime }) => {
    const r = await RUNTIMES[runtime].execute(b.probe, { mode: "exec" });
    expect(r.error).toBeUndefined();
    const states = laneStates(b);
    const reports = (r.logs || []).map((l) => l.split(" | "));
    expect(reports.map(([id]) => id)).toEqual(b.steps.flatMap((s) => s.id ?? []));
    // a step that changes a panel has to be one the probe reports it at
    for (const s of b.steps) {
      const report = reports.find(([id]) => s.id !== undefined && id === s.id) ?? [];
      for (const lane of Object.keys(s.set ?? {}))
        expect(
          report.some((l) => l.startsWith(`${lane}: `)),
          `the probe never reports ${lane} where "${s.note}" sets it`,
        ).toBe(true);
    }
    for (const [id, ...lanes] of reports) {
      const shown = states[b.steps.findIndex((s) => s.id === id)];
      expect(lanes.length, `${id} reports no lane`).toBeGreaterThan(0);
      for (const lane of lanes) {
        const cut = lane.indexOf(": ");
        const name = lane.slice(0, cut);
        expect(`${id} ${name}: ${laneText(shown[name])}`).toBe(`${id} ${lane}`);
      }
    }
  });
});

// A scene's probe is the program it draws, reporting what the picture shows.
describe("lesson scene calibration", () => {
  const scenes = CONCEPTS.flatMap((c) =>
    c.lessonBody.flatMap((b) =>
      b.kind === "scene"
        ? b.views.map((view) => ({
            where: [c.id, view.name].filter(Boolean).join(", "),
            b,
            view,
            runtime: snippetRuntime(c.meta.runtime),
          }))
        : [],
    ),
  );
  it.each(scenes)("$where: shows what the program does", async ({ b, view, runtime }) => {
    const r = await RUNTIMES[runtime].execute(view.probe, { mode: "exec" });
    expect(r.error).toBeUndefined();
    const states = sceneStates(view);
    const parts = [...b.items, ...b.wires];
    const reports = (r.logs || []).map((l) => l.split(" | "));
    expect(reports.map(([id]) => id)).toEqual(view.steps.flatMap((s) => s.id ?? []));
    view.steps.forEach((s, i) => {
      const said = (
        reports.find(([id]) => s.id !== undefined && id === s.id) ?? []
      ).slice(1);
      for (const line of said) {
        const part = parts.find((p) => p.id === line.slice(0, line.indexOf(": ")));
        expect(part, `${s.id} reports an unknown part: ${line}`).toBeDefined();
        expect(`${s.id} ${part!.id}: ${sceneText(part!, states[i])}`).toBe(
          `${s.id} ${line}`,
        );
      }
      // whatever a step makes the picture claim, the probe has to report
      for (const part of parts) {
        if ("kind" in part && (part.kind === "dot" || part.kind === "pointer")) continue;
        const before = i ? states[i - 1] : {};
        if (sceneText(part, before) !== sceneText(part, states[i]))
          expect(
            said.some((l) => l.startsWith(`${part.id}: `)),
            `the probe never reports ${part.id} where "${s.note}" changes it`,
          ).toBe(true);
      }
    });
    expect(b.items.some((item) => isShown(item, states[0]))).toBe(true);
  });
});

// The queue block computes its answer from what the learner sets up, so every
// form in every order it can reach is run on React, all in one program.
describe("lesson queue calibration", () => {
  const FORMS: QueueForm[] = ["value", "captured", "updater"];
  const orders = (calls: QueueCall[]): QueueCall[][] =>
    calls.length < 2
      ? [calls]
      : calls.flatMap((c, i) =>
          orders(calls.filter((_, j) => j !== i)).map((rest) => [c, ...rest]),
        );
  const forms = (calls: QueueCall[]): QueueCall[][] =>
    calls.reduce<QueueCall[][]>(
      (all, { n }) => all.flatMap((a) => FORMS.map((form) => [...a, { form, n }])),
      [[]],
    );

  const queues = CONCEPTS.flatMap((c) =>
    c.lessonBody.flatMap((b, i) =>
      b.kind === "queue" ? [{ where: `${c.id}.lesson[${i}]`, b }] : [],
    ),
  );
  it.each(queues)("$where: every arrangement matches React", async ({ b }) => {
    const all = new Map(
      forms(b.calls)
        .flatMap(orders)
        .map((calls) => [queueCode(b.start, calls), calls]),
    );
    const program = [...all.keys()].map(
      (code) => `{
${code}
const r = render(<Counter />);
await r.act(() => r.find('button').props.onClick());
console.log(r.text());
}`,
    );
    const r = await RUNTIMES.react.execute(program.join("\n"), { mode: "exec" });
    expect(r.error).toBeUndefined();
    expect(r.logs).toEqual(
      [...all.values()].map((calls) => String(walkQueue(b.start, calls).at(-1)!.after)),
    );
  });
});

// The concept example is a run block by another name — same contract.
describe("concept example calibration", () => {
  for (const c of CONCEPTS) {
    it(`${c.track}/${c.id} example: executes cleanly`, async () => {
      const r = await RUNTIMES[snippetRuntime(c.meta.runtime)].execute(c.example, {
        mode: "exec",
      });
      expect(r.error).toBeUndefined();
    });
  }
});
