import { test, expect } from "@playwright/test";
import { CONCEPTS } from "../src/content/concepts";
// the transpile half directly — grade.ts needs import.meta.glob, which the
// Playwright runner does not provide
import { transpileTsx } from "../src/sandbox/ts/transpile";
import { domHarnessPath, runInDomHarness } from "./helpers";
import type { RunResult } from "../src/sandbox/runtime";
import type { NamedTest } from "../src/types";

// The calibration truth for dom-runtime content. The vitest selftest cannot
// host this runtime: node has no real layout, and a jsdom stand-in would
// calibrate content against a model while production grades against the real
// thing — the exact drift the runtimes exist to refuse. So every dom-runtime
// concept's items run here, through the real harness page, on all three
// engines: stub fails, solution passes, debrief passes, predict output
// matches, compare sides match their `throws`. The same contract selftest
// enforces for every other runtime.
//
// While authoring dom content: `npm run test:e2e -- dom-calibration`; the
// full suite before merge, per AGENTS.md.

const domConcepts = CONCEPTS.filter((c) => c.meta.runtime === "dom");

const norm = (s: string) => s.trim();

/** The production transpile step, loop guard on — a source that will not
 * compile is a content bug and fails the calibration loudly. */
function guarded(source: string, fileName?: string): string {
  const reply = transpileTsx(source, fileName ?? "main.js", true);
  if (reply.fatal || reply.code === null)
    throw new Error(reply.fatal ?? reply.diagnostics.map((d) => d.formatted).join("\n"));
  return reply.code;
}

const guardedTests = (tests: NamedTest[]): NamedTest[] =>
  tests.map((t) => ({ name: t.name, code: guarded(t.code, "check.js") }));

test("dom-runtime content exists to calibrate", () => {
  test.skip(
    domConcepts.length === 0,
    "no dom-runtime concepts yet — the first Phase C track brings them, and this spec becomes their selftest",
  );
  expect(domConcepts.length).toBeGreaterThan(0);
});

for (const c of domConcepts) {
  test.describe(`${c.track}/${c.id}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(domHarnessPath());
    });

    for (const itm of [c.intro, ...c.variants]) {
      if (itm.kind === "predict") {
        test(`${itm.key}: predicted output matches real execution`, async ({ page }) => {
          const r = await runInDomHarness(page, {
            mode: "exec",
            code: guarded(itm.code),
            tests: [],
          });
          expect(r.error, "predict code must run clean").toBeUndefined();
          expect((r.logs ?? []).map(norm).filter(Boolean)).toEqual(
            itm.expected.map(norm),
          );
        });
      } else if (itm.kind === "compare") {
        test(`${itm.key}: sides behave as declared, answer key well-formed`, async ({
          page,
        }) => {
          for (const side of [itm.a, itm.b]) {
            const r: RunResult = await runInDomHarness(page, {
              mode: "exec",
              code: guarded(side.code),
              tests: [],
            });
            const errored = !!r.error || !!r.timeout;
            expect(
              errored,
              `${itm.key} "${side.label}": ${side.throws ? "declared throws but ran clean" : `expected clean, got ${r.error ?? "timeout"}`}`,
            ).toBe(!!side.throws);
          }
          expect(itm.options.length).toBeGreaterThanOrEqual(3);
          expect(new Set(itm.options.map((o) => o.id)).size).toBe(itm.options.length);
          expect(itm.options.filter((o) => o.correct).length).toBe(1);
          expect(itm.explain.paras.length).toBeGreaterThan(0);
        });
      } else {
        test(`${itm.key}: solution passes, stub fails, debrief passes`, async ({
          page,
        }) => {
          const grade = (code: string) =>
            runInDomHarness(page, {
              mode: "tests",
              code: guarded(code, itm.fileLabel),
              tests: guardedTests(itm.tests),
            });

          const sol = await grade(itm.solution);
          const failing = (sol.results ?? []).filter((t) => !t.pass);
          expect(
            failing,
            failing
              .map((t) => `${t.name}: ${t.error ?? `${t.actual} ≠ ${t.expected}`}`)
              .join("\n"),
          ).toEqual([]);
          expect(sol.results!.length).toBeGreaterThan(0);

          const stub = await grade(itm.stub);
          expect(
            stub.results!.filter((t) => !t.pass).length,
            "the stub must fail at least one check",
          ).toBeGreaterThan(0);

          if (itm.debrief?.code) {
            const debrief = await grade(itm.debrief.code);
            expect(
              (debrief.results ?? []).filter((t) => !t.pass),
              "a debrief claims to be an expert solution — full suite, green",
            ).toEqual([]);
          }
        });
      }
    }
  });
}
