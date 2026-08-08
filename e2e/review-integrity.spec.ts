import { test, expect } from "@playwright/test";
import {
  STORAGE_KEY,
  conceptById,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  takeRefresher,
} from "./helpers";

// The two defects from the July 27 review-integrity session. Both wrote
// fabricated unassisted-recall records — the thing a future FSRS migration
// calibrates on — and both are pinned by store tests only. Nothing drove
// either one through a real worker, a real navigation, and real localStorage,
// which is where they actually happened.
//
// The stale run has to be walked into a second challenge rather than home.
// Going home already dropped the result before the fix, because the commit
// branch reads the mode it finds rather than the mode it started in — so a
// spec that only escapes to home passes against the defect and proves nothing.

const CONCEPT = "closures";
const ITEM = "closures.intro";
const NEXT_CONCEPT = "arrays";

/**
 * Hold the worker long enough that the run is still going through both of the
 * navigation clicks below.
 *
 * Whether it then finishes as a pass or trips the 2s execution timeout depends
 * on how fast the machine spawns the worker, and the assertion deliberately
 * does not care: the contract is that nothing from the previous run reports on
 * the item that replaced it, and a stale termination notice is as wrong as a
 * stale pass. The "running…" assertion below is what stops a fast machine from
 * turning this into a test that quietly stopped testing.
 */
const STALL_MS = 1200;
const stall = `const __e2eStart = Date.now();\nwhile (Date.now() - __e2eStart < ${STALL_MS}) {}\n`;

test("a run does not land on the item that replaced it", async ({ page }) => {
  const solution = editorItemByKey(ITEM).solution;
  const next = conceptById(NEXT_CONCEPT);
  await seedReviewDue(page, NEXT_CONCEPT, { vNext: 1, stability: 4 });

  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("first pass");

  // code that passes every test, so whatever the abandoned run lands on lands
  // as a pass — the loudest form of the defect and the easiest to assert on
  await replaceEditorCode(page, stall + solution);

  // deliberately not awaited: the run has to still be running through both of
  // the clicks below. Home's "Review now" is the shortest path from one
  // challenge into another — two clicks, comfortably inside the stall.
  await page.getByTestId("run-tests").click();
  await expect(page.getByTestId("run-tests")).toContainText("running…");
  await page.getByRole("button", { name: "← esc" }).click();
  await page.getByRole("button", { name: `Review now: ${next.title}` }).click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");

  // outlast the abandoned run, then read the dock the learner is looking at
  await page.waitForTimeout(STALL_MS + 1800);

  await expect(
    page.getByTestId("results-head"),
    "the previous item's run must not report on this one",
  ).toHaveText("tests — not run yet");
  await expect(
    page.getByTestId("rate-bar"),
    "a review nobody has run must not be ratable",
  ).toBeHidden();

  const snap = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
  const mem = snap
    ? ((JSON.parse(snap) as { mem?: Record<string, unknown> }).mem ?? {})
    : {};
  expect(
    mem[CONCEPT],
    "the challenge that was abandoned must not have scheduled itself either",
  ).toBeUndefined();
});

test("a finished item does not hand the learner their own answer back", async ({
  page,
}) => {
  const item = editorItemByKey(ITEM);
  const marker = "// e2e answered marker 8871";

  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("first pass");

  await replaceEditorCode(page, `${marker}\n${item.solution}`);
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  await expect(page.getByTestId("outcome-bar")).toBeVisible();

  // the draft is what the next visit would be served, so assert on the draft
  // itself and not only on the symptom below
  const drafts = await page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw
      ? ((JSON.parse(raw) as { drafts?: Record<string, string> }).drafts ?? {})
      : {};
  }, STORAGE_KEY);
  expect(
    Object.values(drafts).some((d) => d.includes(marker)),
    "a terminal outcome must drop the answer it was graded from",
  ).toBe(false);

  // practice serves the same intro item this concept was just completed on,
  // so this is the learner meeting their own finished answer again
  await page.getByTestId("outcome-continue").click();
  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await expect(page.getByTestId("start-challenge")).toHaveText(/Practice the challenge/);
  await page.getByTestId("start-challenge").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("practice");

  const editor = page.locator(".cm-content");
  await expect(editor).toContainText(
    item.stub.split("\n").filter(Boolean)[0].trim().slice(0, 40),
  );
  await expect(editor).not.toContainText(marker);
});
