import { readdirSync } from "node:fs";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import { CONCEPTS, SYLLABUS_ORDER } from "../src/content/concepts";
import { recommendedNext } from "../src/engine/session";
import { conceptRoute, pathFor } from "../src/router/routes";
import { isEditorItem } from "../src/types";
import type {
  CompareItem,
  Concept,
  EditorItem,
  MemoryState,
  NamedTest,
  PredictItem,
} from "../src/types";
import type { RunResult } from "../src/sandbox/runtime";
import { DOM_MSG, DOM_REPLY } from "../src/sandbox/dom/protocol";

/** The one localStorage key the whole app persists its snapshot under. */
export const STORAGE_KEY = "coderetain-v1";
/** The append-only review history, versioned separately from the snapshot. */
export const LOG_KEY = "coderetain-log-v1";

// Shared plumbing for the e2e specs. Content comes straight from the registry
// (the same import the app builds from), so specs never carry a copied stub or
// solution that could drift out of calibration.

export function conceptById(id: string): Concept {
  const c = CONCEPTS.find((x) => x.id === id);
  if (!c) throw new Error(`no concept '${id}' in the registry`);
  return c;
}

/** Editor item (has stub/solution) by its item key, across intros and variants. */
export function editorItemByKey(key: string): EditorItem {
  for (const c of CONCEPTS) {
    for (const it of [c.intro, ...c.variants]) {
      if (it.key === key) {
        if (!isEditorItem(it))
          throw new Error(`item '${key}' is a ${it.kind}, not an editor item`);
        return it;
      }
    }
  }
  throw new Error(`no item '${key}' in the registry`);
}

/** Compare item (has two sides and an answer key) by its item key. */
export function compareItemByKey(key: string): CompareItem {
  for (const c of CONCEPTS) {
    for (const it of [c.intro, ...c.variants]) {
      if (it.key === key) {
        if (it.kind !== "compare") throw new Error(`item '${key}' is not a compare`);
        return it;
      }
    }
  }
  throw new Error(`no item '${key}' in the registry`);
}

/** The index a review must serve to reach `key` among its concept's variants. */
export function variantIndexOf(key: string): { conceptId: string; index: number } {
  for (const c of CONCEPTS) {
    const index = c.variants.findIndex((v) => v.key === key);
    if (index >= 0) return { conceptId: c.id, index };
  }
  throw new Error(`no variant '${key}' in the registry`);
}

/**
 * Take the refresher, if the first-contact choice is on screen.
 *
 * An unstarted concept opens on "Refresh first / Test what I remember" rather
 * than on the lesson (docs/cold-diagnostics.md). Specs that are about the
 * lesson, the challenge or the scheduler — not about that choice — call this
 * to get past it, and it is a no-op on a started concept, which is what lets
 * one line cover both cases.
 */
export async function takeRefresher(page: Page): Promise<void> {
  const refresh = page.getByTestId("refresh-first");
  // A lesson page renders one of two things: the choice, or the lesson with
  // its challenge button. Wait for either before asking which. count() does
  // not wait, and on a slow engine it ran before the first render: it saw
  // nothing, took the no-op branch on a concept that was not started, and
  // the spec then waited out its timeout for a lesson that was never opened.
  await expect(refresh.or(page.getByTestId("start-challenge")).first()).toBeVisible();
  if (await refresh.isVisible()) await refresh.click();
}

/** A concept's canonical URL path, from the router rather than a copy of it. */
export function conceptPath(c: Concept): string {
  const route = conceptRoute(c.id);
  if (!route) throw new Error(`no route for concept '${c.id}'`);
  return pathFor(route);
}

/**
 * The concept a drained review queue continues into, given a seed in which
 * `completed` are the only concepts with a memory record.
 *
 * This calls the app's own selection rule rather than restating it, so a spec
 * that asserts the chain lands somewhere can't drift from where the app would
 * actually send the learner when the curriculum or the prerequisite graph
 * changes. Only `reps` is read to decide completion (engine/prereqs), so a
 * memory record with nothing else in it is enough here.
 *
 * SYLLABUS_ORDER, matching what the store passes: array position is the
 * curriculum tiebreak, so ranking the same memory against authoring order
 * gives a different answer than the app would.
 */
export function chainedNext(completed: string[]): Concept {
  const mem = Object.fromEntries(
    completed.map((id) => [id, { reps: 2 } as MemoryState]),
  ) as Record<string, MemoryState>;
  const next = recommendedNext(SYLLABUS_ORDER, mem);
  if (!next) throw new Error(`nothing recommended after ${completed.join(", ")}`);
  return next;
}

/** Predict item (has code/expected) by its item key. */
export function predictItemByKey(key: string): PredictItem {
  for (const c of CONCEPTS) {
    for (const it of [c.intro, ...c.variants]) {
      if (it.key === key) {
        if (it.kind !== "predict") throw new Error(`item '${key}' is not a predict`);
        return it;
      }
    }
  }
  throw new Error(`no item '${key}' in the registry`);
}

/**
 * Seed a snapshot where one concept is due for review, before the app boots.
 * Guarded so a reload later in the test keeps whatever the app wrote instead
 * of re-seeding over it. vNext picks the variant a review will serve
 * (variants[vNext % variants.length]); `relearn` puts the concept in the
 * post-lapse state a corrective review has to clear.
 */
export async function seedReviewDue(
  // a context as readily as a page: the multi-tab specs need both tabs to boot
  // from the same seed, and seeding one page leaves the other booting empty
  page: Page | BrowserContext,
  conceptId: string,
  opts: { vNext?: number; stability?: number; relearn?: boolean; lapses?: number } = {},
): Promise<void> {
  await page.addInitScript(
    (seed) => {
      try {
        // Only storage the app has never touched. A reset leaves no snapshot
        // but does leave the log's tombstone, and re-seeding after one would
        // put back exactly what the spec just erased.
        if (localStorage.getItem(seed.key) || localStorage.getItem(seed.logKey)) return;
        localStorage.setItem(
          seed.key,
          JSON.stringify({
            v: 2,
            mem: {
              [seed.id]: {
                stability: seed.stability,
                difficulty: 0.3,
                dueAt: Date.now() - 5 * 60_000,
                reps: 2,
                lapses: seed.lapses,
                vNext: seed.vNext,
                relearn: seed.relearn,
              },
            },
            clockOffset: 0,
            streak: { count: 0, last: null },
            drafts: {},
          }),
        );
      } catch {
        /* opaque origin (about:blank) — nothing to seed there */
      }
    },
    {
      key: STORAGE_KEY,
      logKey: LOG_KEY,
      id: conceptId,
      vNext: opts.vNext ?? 1,
      stability: opts.stability ?? 4,
      relearn: opts.relearn ?? false,
      lapses: opts.lapses ?? 0,
    },
  );
}

/** One concept's seeded memory, in the terms a spec thinks in. */
export interface SeededMemory {
  /** when the next review falls, relative to now; negative is overdue */
  dueInDays?: number;
  stability?: number;
  /** which variant the next review serves (variants[vNext % length]) */
  vNext?: number;
  /** reps > 0 is the whole definition of "started" (engine/prereqs) */
  reps?: number;
  lapses?: number;
  relearn?: boolean;
}

/**
 * Seed several concepts at once, before the app boots.
 *
 * seedReviewDue covers the one case most specs want. This is for the session
 * card and the skill map, which are about the shape of the whole curriculum:
 * what is started, what is due, and what is still behind a prerequisite. Same
 * guard — a reload later in the test keeps whatever the app wrote.
 */
export async function seedProgress(
  page: Page | BrowserContext,
  mem: Record<string, SeededMemory>,
): Promise<void> {
  const records = Object.entries(mem).map(([id, m]) => ({
    id,
    dueInDays: m.dueInDays ?? 1,
    stability: m.stability ?? 4,
    vNext: m.vNext ?? 0,
    reps: m.reps ?? 2,
    lapses: m.lapses ?? 0,
    relearn: m.relearn ?? false,
  }));
  await page.addInitScript(
    (seed) => {
      try {
        // Only storage the app has never touched. A reset leaves no snapshot
        // but does leave the log's tombstone, and re-seeding after one would
        // put back exactly what the spec just erased.
        if (localStorage.getItem(seed.key) || localStorage.getItem(seed.logKey)) return;
        const mem: Record<string, unknown> = {};
        for (const r of seed.records) {
          mem[r.id] = {
            stability: r.stability,
            difficulty: 0.3,
            dueAt: Date.now() + r.dueInDays * 86_400_000,
            reps: r.reps,
            lapses: r.lapses,
            vNext: r.vNext,
            relearn: r.relearn,
          };
        }
        localStorage.setItem(
          seed.key,
          JSON.stringify({
            v: 2,
            mem,
            clockOffset: 0,
            streak: { count: 0, last: null },
            drafts: {},
          }),
        );
      } catch {
        /* opaque origin (about:blank) — nothing to seed there */
      }
    },
    { key: STORAGE_KEY, logKey: LOG_KEY, records },
  );
}

/** The persisted memory record for one concept, read back out of the browser. */
export async function storedMemory(page: Page, conceptId: string): Promise<MemoryState> {
  const raw = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
  expect(raw, "the app should have persisted a snapshot").not.toBeNull();
  const snap = JSON.parse(raw as string) as { mem: Record<string, MemoryState> };
  const m = snap.mem[conceptId];
  expect(m, `no persisted memory for '${conceptId}'`).toBeTruthy();
  return m;
}

/**
 * A built worker's URL path, by filename prefix. Both bundled workers carry a
 * content hash (vite.config.ts), so the specs read the name out of the
 * artifact they are running against rather than hard-coding one that changes
 * every time the chunk does.
 */
function builtWorkerPath(prefix: string): string {
  const pattern = new RegExp(`^${prefix}-[^/]+\\.js$`);
  const built = readdirSync(new URL("../dist", import.meta.url)).filter((f) =>
    pattern.test(f),
  );
  if (built.length !== 1) {
    throw new Error(
      `expected exactly one dist/${prefix}-*.js, found ${built.length}: ${built.join(", ")}`,
    );
  }
  return "/" + built[0];
}

/** The TypeScript compiler worker. */
export const tsWorkerPath = () => builtWorkerPath("ts-worker");

/** The React/Vue framework worker. */
export const fwWorkerPath = () => builtWorkerPath("fw-worker");

/** The dom runtime's harness page — hashed like the workers, found the same
 * way. */
export function domHarnessPath(): string {
  const built = readdirSync(new URL("../dist", import.meta.url)).filter((f) =>
    /^dom-harness-[^/]+\.html$/.test(f),
  );
  if (built.length !== 1) {
    throw new Error(
      `expected exactly one dist/dom-harness-*.html, found ${built.length}: ${built.join(", ")}`,
    );
  }
  return "/" + built[0];
}

/**
 * Drive one run through the dom harness the way the adapter does, minus the
 * iframe: the spec navigates the harness page top-level (parent === self, so
 * the page's own origin and source checks still hold) and posts the payload.
 * Callers hand in code already transpiled with the loop guard — the specs use
 * the same transpileTsx the production adapter composes, so what runs here is
 * the deployed pipeline, not a test-only variant.
 */
export function runInDomHarness(
  page: Page,
  payload: { mode: "exec" | "tests"; code: string; tests: NamedTest[] },
): Promise<RunResult> {
  return page.evaluate(
    ({ payload, msg, reply }) =>
      new Promise((resolve) => {
        window.addEventListener("message", function onMsg(e: MessageEvent) {
          const d = e.data as { type?: unknown; result?: unknown };
          if (d && d.type === reply) {
            window.removeEventListener("message", onMsg);
            resolve(d.result as never);
          }
        });
        window.postMessage({ type: msg, payload }, location.origin);
      }),
    { payload, msg: DOM_MSG, reply: DOM_REPLY },
  );
}

/** Home → due banner → the review challenge for the seeded concept. */
export async function startDueReview(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
}

/**
 * Replace the whole CodeMirror buffer. Select-all plus a synthetic paste event
 * goes through CM's own input path (the DOM has no textarea to fill), then the
 * longest line is asserted back out of the rendered document.
 *
 * `focusOnly` skips the click and focuses the contenteditable directly: at
 * 320px the editor sits inside two nested scroll containers, and a
 * center-point click lands on whatever the outer container has scrolled over
 * it. Focus is the same entry point CodeMirror gets from a tap, minus the
 * hit-testing — everything after it is identical, so the run is still graded
 * from a buffer the editor itself accepted.
 */
export async function replaceEditorCode(
  page: Page,
  code: string,
  opts: { focusOnly?: boolean } = {},
): Promise<void> {
  const content = page.locator(".cm-content");
  if (opts.focusOnly) await content.focus();
  else await content.click();
  await page.keyboard.press("ControlOrMeta+a");
  await content.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    // Firefox drops the clipboardData init member (it reads back null), so
    // CodeMirror would fall through to its capture-paste path and land an
    // empty document. An own property shadows the prototype getter in every
    // engine, so all three browsers see the same DataTransfer.
    Object.defineProperty(ev, "clipboardData", { value: data });
    el.dispatchEvent(ev);
  }, code);
  const probe = code
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0];
  await expect(content).toContainText(probe.slice(0, 60));
}

/**
 * Pulls `stability Xd → Yd` back out of a rendered outcome line.
 *
 * Specs assert which way the number moved, not what the two numbers are. Under
 * SM-2 you could work them out by hand. Under FSRS they fall out of a
 * 21-parameter fit, so pinning them turns every spec into a change-detector
 * that needs re-blessing whenever the weights move. What the product actually
 * promises is the direction. A clean pass grows the interval and a lapse
 * shortens it without resetting it. The exact figures belong in the unit
 * oracle, where they get checked against a reference implementation instead of
 * against themselves.
 */
export async function stabilityShift(
  page: Page,
): Promise<{ before: number; after: number }> {
  const text = (await page.getByTestId("outcome-detail").textContent()) ?? "";
  const m = /stability ([\d.]+)d → ([\d.]+)d/.exec(text);
  if (!m) throw new Error(`no "stability Xd → Yd" in outcome detail: "${text}"`);
  return { before: Number(m[1]), after: Number(m[2]) };
}

/** Click Run and wait for the results header to state the expected verdict. */
export async function runAndExpect(
  page: Page,
  head: RegExp,
  timeoutMs = 30_000,
): Promise<void> {
  await page.getByTestId("run-tests").click();
  await expect(page.getByTestId("results-head")).toHaveText(head, { timeout: timeoutMs });
}

/**
 * Type a prediction into the predict pane — one console line per row, which is
 * the contract the pane states and the grader enforces. The textarea is
 * uncontrolled (React only reads its change events), so the value is asserted
 * back before anything is graded off it.
 */
export async function fillPrediction(page: Page, lines: string[]): Promise<void> {
  const text = lines.join("\n");
  const ta = page.getByLabel("Your predicted console output");
  await ta.fill(text);
  await expect(ta).toHaveValue(text);
}

/** Click Check output and wait for the predict verdict. */
export async function checkPredictionAndExpect(
  page: Page,
  head: RegExp,
  timeoutMs = 30_000,
): Promise<void> {
  await page.getByRole("button", { name: /Check output/ }).click();
  await expect(page.getByTestId("results-head")).toHaveText(head, { timeout: timeoutMs });
}
