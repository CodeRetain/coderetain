import { test, expect } from "@playwright/test";
import {
  conceptById,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  startDueReview,
} from "./helpers";

// The core learning loop, driven the way a learner drives it. The rating bar
// only exists in review mode, and reviews launch from the due queue (a
// deliberate routing decision — challenges have no URL of their own), so the
// loop is: deep-link into the lesson, then home, then the due review.
//
// The scheduler assertions are the point: what the outcome bar SAYS must
// follow the assistance-aware rules, and an assisted pass must never show the
// long-interval outcome.

const CONCEPT = "closures";
// seeded vNext 1 → variants[1] = closures.v2, an editor (debug) item
const ITEM = "closures.v2";

test("fail, hint, fix, pass: capped rating, relearn scheduling surfaced", async ({ page }) => {
  const lesson = conceptById(CONCEPT);
  const item = editorItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });

  // deep link → lesson renders (seeded reps flip the button label)
  await page.goto("/javascript/closures");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(lesson.lessonTitle);
  await expect(page.getByTestId("start-challenge")).toHaveText(/Practice the challenge/);

  // the due review lives behind the home queue. A deep link has no originating
  // page, so the lesson's back control goes one level up to the track, and home
  // is one more step from there. (The header repeats the due count, so scope
  // the banner assertion to main.)
  await page.getByRole("link", { name: "← back to JavaScript" }).click();
  await expect(page).toHaveURL("/javascript");
  await page.getByRole("link", { name: "← all tracks" }).click();
  await expect(page.locator("#main").getByText(/Reviews due · 1/)).toBeVisible();
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();

  // a real keystroke edit in the CodeMirror buffer
  const editor = page.locator(".cm-content");
  await expect(editor).toContainText("const current = store.get()");
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" // first try");
  await expect(editor).toContainText("// first try");

  // run the (still broken) code: graded, failing, no eval/CSP fatality
  await runAndExpect(page, /tests 1\/4 passing/);
  await expect(page.getByText("✕").first()).toBeVisible();

  // one conceptual hint
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByText("once per report, or once ever?")).toBeVisible();

  // fix with the calibrated solution from the registry, pass
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests 4\/4 passing/);

  // rating bar: collected, but capped — the ×1.3 promise is gone
  const rateBar = page.getByTestId("rate-bar");
  await expect(rateBar).toBeVisible();
  await expect(page.getByTestId("rate-note")).toHaveText(/assisted recall — the rating is recorded/);
  await expect(page.getByTestId("rate-easy")).not.toContainText("×1.3");
  await page.getByTestId("rate-hard").click();

  // scheduler consequence, as shown to the learner: relearn tomorrow, not growth
  await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("recovered after failed attempts");
  await expect(detail).toContainText("confirm it tomorrow");
  await expect(detail).not.toContainText("next due");

  // queue is drained → Done → home
  await expect(page.getByTestId("outcome-continue")).toHaveText(/Done/);
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText(/nothing due · next review/)).toBeVisible();
});

test("solution-revealed pass is scheduled as a lapse, never the long interval", async ({ page }) => {
  const item = editorItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  await startDueReview(page);

  // walk the whole ladder — the last tier is the solution
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByTestId("hint-reveal")).toContainText("Reveal tier 2");
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByTestId("hint-reveal")).toContainText("Reveal tier 3");
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByTestId("hint-reveal")).toHaveCount(0);

  // first graded attempt passes — but only after reading the answer
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests 4\/4 passing/);

  await expect(page.getByTestId("rate-note")).toHaveText(/assisted recall/);
  await expect(page.getByTestId("rate-easy")).not.toContainText("×1.3");
  await page.getByTestId("rate-easy").click();

  // "felt easy" after reading the answer is not recall: lapse messaging,
  // and specifically NOT the grown-interval outcome
  await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("solution revealed — scheduled as a lapse");
  await expect(detail).toContainText("confirm it tomorrow");
  await expect(detail).not.toContainText("next due");
  await expect(detail).not.toContainText("easy ×1.3");
});

test("unassisted first-attempt pass earns the full interval", async ({ page }) => {
  const item = editorItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  await startDueReview(page);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests 4\/4 passing/);

  // uncapped: the bar advertises what easy will do
  await expect(page.getByTestId("rate-note")).toHaveText("easy multiplies the new interval by 1.3");
  await expect(page.getByTestId("rate-easy")).toContainText("×1.3");
  await page.getByTestId("rate-easy").click();

  // the control that gives the not-long-interval assertions their teeth
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("stability 4d → 11d");
  await expect(detail).toContainText("next due");
  await expect(detail).toContainText("easy ×1.3");
  await expect(page.getByText("+7d stability")).toBeVisible();
});
