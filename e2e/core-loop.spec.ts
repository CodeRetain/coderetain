import { test, expect } from "@playwright/test";
import {
  chainedNext,
  checkPredictionAndExpect,
  conceptById,
  conceptPath,
  editorItemByKey,
  fillPrediction,
  predictItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedProgress,
  seedReviewDue,
  stabilityShift,
  startDueReview,
  storedMemory,
  takeRefresher,
} from "./helpers";

// The core learning loop, driven the way a learner drives it. The rating bar
// only exists in review mode, and reviews launch from the due queue (a
// deliberate routing decision — challenges have no URL of their own), so the
// loop is: deep-link into the lesson, then home, then the due review.
//
// The scheduler assertions are the point: what the outcome bar SAYS must
// follow the assistance-aware rules, and an assisted pass must never show the
// long-interval outcome.
//
// Those assertions are about direction, not arithmetic. A clean pass grows the
// interval and says "next due". An assisted one shortens it and says "confirm
// it tomorrow". The figures come out of the FSRS fit and get checked against a
// reference implementation in the unit oracle, so pinning them here would only
// mean re-blessing this spec every time the weights move.

const CONCEPT = "closures";
// seeded vNext 1 → variants[1] = closures.v2, an editor (debug) item
const ITEM = "closures.v2";

test("fail, hint, fix, pass: capped rating, relearn scheduling surfaced", async ({
  page,
}) => {
  const lesson = conceptById(CONCEPT);
  const item = editorItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });

  // deep link → lesson renders (seeded reps flip the button label)
  await page.goto("/javascript/closures");
  await takeRefresher(page);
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
  await runAndExpect(page, /1\/4 tests passing/);
  await expect(page.locator("[data-result='fail']").first()).toBeVisible();

  // one conceptual hint
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByText("once per report, or once ever?")).toBeVisible();

  // fix with the calibrated solution from the registry, pass
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);

  // rating bar shows up and is capped, so no promise of a longer interval
  const rateBar = page.getByTestId("rate-bar");
  await expect(rateBar).toBeVisible();
  await expect(page.getByTestId("rate-note")).toHaveText(
    /assisted recall — the rating is recorded/,
  );
  await expect(page.getByTestId("rate-easy")).not.toContainText("longer");
  await page.getByTestId("rate-hard").click();

  // What the learner is told. A failed first attempt grades Again, so this is a
  // lapse and it comes back tomorrow. SM-2 held stability flat here. FSRS
  // shortens it, which is the honest reading of "I couldn't produce this from
  // memory today".
  await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText(
    "passed after failed attempts — scheduled as a lapse",
  );
  await expect(detail).toContainText("confirm it tomorrow");
  await expect(detail).not.toContainText("next due");

  // shortened but not reset, which is the whole point of a lapse under FSRS
  const lapse = await stabilityShift(page);
  expect(lapse.after).toBeLessThan(lapse.before);
  expect(lapse.after).toBeGreaterThan(0);

  // queue is drained, so the session ends where the home card said it would:
  // on the one new concept the prerequisite graph has cleared, not back on
  // home with a Start session button to press again
  const next = chainedNext([CONCEPT]);
  await expect(page.getByTestId("outcome-continue")).toHaveText(`Learn ${next.title} ↩`);
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(next));
  // an unstarted concept lands on the first-contact choice, named for the
  // concept rather than for the mechanism its lessonTitle states
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.title);
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.lessonTitle);
});

test("solution-revealed pass is scheduled as a lapse, never the long interval", async ({
  page,
}) => {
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
  await runAndExpect(page, /4\/4 tests passing/);

  await expect(page.getByTestId("rate-note")).toHaveText(/assisted recall/);
  await expect(page.getByTestId("rate-easy")).not.toContainText("longer");
  await page.getByTestId("rate-easy").click();

  // "felt easy" after reading the answer is not recall: lapse messaging,
  // and specifically NOT the grown-interval outcome
  await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("solution revealed — scheduled as a lapse");
  await expect(detail).toContainText("confirm it tomorrow");
  await expect(detail).not.toContainText("next due");
  await expect(detail).not.toContainText("rated easy");

  // the rating reached neither the grade nor the interval
  const lapse = await stabilityShift(page);
  expect(lapse.after).toBeLessThan(lapse.before);
  expect(lapse.after).toBeGreaterThan(0);
});

test("practice again serves an unseen variant and leaves the schedule alone", async ({
  page,
}) => {
  const c = conceptById(CONCEPT);
  // started and not due: the state the card offers "Practice again" in. No
  // review has been logged and nothing has been practised, so every variant is
  // unseen and the rotation takes the first one in pool order.
  await seedProgress(page, { [CONCEPT]: { dueInDays: 6 } });
  await page.goto("/");
  const before = await storedMemory(page, CONCEPT);

  await page.getByRole("button", { name: `Practice again: ${c.title}` }).click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("practice");
  // the intro is what the button used to replay; it must not be what opens
  const brief = page.getByRole("heading", { level: 2 }).first();
  await expect(brief).not.toHaveText(c.intro.title);
  await expect(brief).toHaveText(c.variants[0].title);

  // predict items are the one kind that grade with no editor, which is why
  // this walks the pane rather than replacing code
  const predicted = predictItemByKey(c.variants[0].key);
  await fillPrediction(page, predicted.expected);
  await checkPredictionAndExpect(page, /\d+\/\d+ lines match/);

  // graded, debriefed, and the scheduler never heard about it
  await expect(page.getByTestId("outcome-detail")).toContainText("schedule unchanged");
  await expect(page.getByTestId("rate-easy")).toHaveCount(0);
  // field by field rather than deep equality: the seed is a v2 record and the
  // app rewrites it in FSRS quantities on load, which moves `difficulty` and
  // adds `lastReview` for reasons that have nothing to do with practice
  const after = await storedMemory(page, CONCEPT);
  expect(after.dueAt).toBe(before.dueAt);
  expect(after.stability).toBe(before.stability);
  expect(after.reps).toBe(before.reps);
  expect(after.lapses).toBe(before.lapses);
  expect(after.vNext).toBe(before.vNext);
});

test("unassisted first-attempt pass earns the full interval", async ({ page }) => {
  const item = editorItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  await startDueReview(page);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);

  // uncapped: the bar advertises what easy will do
  await expect(page.getByTestId("rate-note")).toHaveText(
    "easy stretches the next interval further than a plain pass",
  );
  await expect(page.getByTestId("rate-easy")).toContainText("longer");
  await page.getByTestId("rate-easy").click();

  // the control that gives the not-long-interval assertions their teeth
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("recalled unaided, rated easy");
  await expect(detail).toContainText("next due");

  // grew, and the gain floats up as a positive number of days
  const grown = await stabilityShift(page);
  expect(grown.after).toBeGreaterThan(grown.before);
  await expect(page.getByText(/^\+[\d.]+d stability$/)).toBeVisible();
});
