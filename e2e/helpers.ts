import { readdirSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { CONCEPTS } from "../src/content/concepts";
import type { Concept, EditorItem } from "../src/types";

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

/**
 * Seed a snapshot where one concept is due for review, before the app boots.
 * Guarded so a reload later in the test keeps whatever the app wrote instead
 * of re-seeding over it. vNext picks the variant a review will serve
 * (variants[vNext % variants.length]).
 */
export async function seedReviewDue(
  page: Page,
  conceptId: string,
  opts: { vNext?: number; stability?: number } = {},
): Promise<void> {
  await page.addInitScript(
    (seed) => {
      try {
        if (localStorage.getItem("coderetain-v1")) return;
        localStorage.setItem(
          "coderetain-v1",
          JSON.stringify({
            v: 2,
            mem: {
              [seed.id]: {
                stability: seed.stability,
                difficulty: 0.3,
                dueAt: Date.now() - 5 * 60_000,
                reps: 2,
                lapses: 0,
                vNext: seed.vNext,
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
    { id: conceptId, vNext: opts.vNext ?? 1, stability: opts.stability ?? 4 },
  );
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
 */
export async function replaceEditorCode(page: Page, code: string): Promise<void> {
  const content = page.locator(".cm-content");
  await content.click();
  await page.keyboard.press("ControlOrMeta+a");
  await content.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, code);
  const probe = code
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)[0];
  await expect(content).toContainText(probe.slice(0, 60));
}

/** Click Run and wait for the results header to state the expected verdict. */
export async function runAndExpect(page: Page, head: RegExp, timeoutMs = 30_000): Promise<void> {
  await page.getByTestId("run-tests").click();
  await expect(page.getByTestId("results-head")).toHaveText(head, { timeout: timeoutMs });
}
