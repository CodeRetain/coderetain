import { readdirSync } from "node:fs";
import { expect, type BrowserContext, type Page } from "@playwright/test";
import { CONCEPTS } from "../src/content/concepts";
import type { Concept, EditorItem, MemoryState, PredictItem } from "../src/types";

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
        if (it.kind === "predict") throw new Error(`item '${key}' is a predict, not an editor item`);
        return it;
      }
    }
  }
  throw new Error(`no item '${key}' in the registry`);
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
        if (localStorage.getItem(seed.key)) return;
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
      id: conceptId,
      vNext: opts.vNext ?? 1,
      stability: opts.stability ?? 4,
      relearn: opts.relearn ?? false,
      lapses: opts.lapses ?? 0,
    },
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
 * The built TypeScript compiler worker's URL path. Its filename carries a
 * content hash (vite.config.ts), so the specs read it out of the artifact they
 * are running against rather than hard-coding a name that changes every time
 * the compiler chunk does.
 */
export function tsWorkerPath(): string {
  const built = readdirSync(new URL("../dist", import.meta.url)).filter((f) =>
    /^ts-worker-[^/]+\.js$/.test(f),
  );
  if (built.length !== 1) {
    throw new Error(`expected exactly one dist/ts-worker-*.js, found ${built.length}: ${built.join(", ")}`);
  }
  return "/" + built[0];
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
 * The `stability Xd → Yd` transition out of a rendered outcome line.
 *
 * Specs assert the *direction* of the move rather than the pair of numbers.
 * Under SM-2 those numbers were arithmetic a spec could reproduce by hand;
 * under FSRS they fall out of a 21-parameter fit and pinning them turns every
 * spec into a change-detector that has to be re-blessed whenever the weights
 * move. What the product actually promises is the direction: a clean pass
 * grows the interval, a lapse shortens it without resetting it. Exact figures
 * belong in the unit oracle, where they are checked against a reference
 * implementation rather than against themselves.
 */
export async function stabilityShift(page: Page): Promise<{ before: number; after: number }> {
  const text = (await page.getByTestId("outcome-detail").textContent()) ?? "";
  const m = /stability ([\d.]+)d → ([\d.]+)d/.exec(text);
  if (!m) throw new Error(`no "stability Xd → Yd" in outcome detail: "${text}"`);
  return { before: Number(m[1]), after: Number(m[2]) };
}

/** Click Run and wait for the results header to state the expected verdict. */
export async function runAndExpect(page: Page, head: RegExp, timeoutMs = 30_000): Promise<void> {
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
