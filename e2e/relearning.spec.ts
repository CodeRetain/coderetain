import { test, expect, type Page } from "@playwright/test";
import {
  chainedNext,
  checkPredictionAndExpect,
  conceptPath,
  editorItemByKey,
  fillPrediction,
  predictItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  stabilityShift,
  startDueReview,
  storedMemory,
} from "./helpers";

// Giving up and coming back is a whole branch of the scheduler that unit tests
// reach directly and no spec drove through the UI. Three things have to hold:
// the escape hatch is only offered once an attempt has actually failed, taking
// it writes a lapse (shortened, flagged for relearning, never reset), and the
// concept then stays off the normal schedule until it is completed again
// without reading the answer.
//
// The clock is the honest part: a lapse is due tomorrow, so the corrective
// review is reached by advancing the demo clock a day (?demo=1 mounts it),
// not by rewriting storage behind the app's back.

const CONCEPT = "closures";
const GIVE_UP = "Mark lapsed — reschedule";
const DAY = 86_400_000;
/** `seedReviewDue` writes a v2 snapshot with difficulty 0.3 on the old 0 to 1
 * scale, and the v3 migration rescales that linearly onto FSRS's 1 to 10. We
 * seed v2 on purpose, so every spec in here also drives the upgrade path a
 * returning learner will take. */
const SEED_DIFFICULTY = 1 + 0.3 * 9;

const giveUpButton = (page: Page) => page.getByRole("button", { name: GIVE_UP });

test("give up is offered only after a failed attempt, and writes a lapse", async ({
  page,
}) => {
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  await startDueReview(page);

  // nothing has been graded yet: there is nothing to give up on
  await expect(giveUpButton(page)).toHaveCount(0);

  // run the stub as it ships — it fails on the merits
  await runAndExpect(page, /1\/4 tests passing/);
  await expect(giveUpButton(page)).toBeVisible();
  await expect(
    page.getByText(/counts as a failed review: stability shortens in proportion/),
  ).toBeVisible();

  await giveUpButton(page).click();

  // a lapse is never rated: the rating bar must not appear on this path
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
  await expect(page.getByTestId("outcome-title")).toHaveText("Lapsed.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText(/stability [\d.]+d → [\d.]+d/);
  await expect(detail).toContainText("shortened, not reset");
  await expect(detail).toContainText("pass it once to rejoin the schedule");

  // shortened rather than reset, which is what the copy just promised. SM-2
  // did this with a flat ×0.4. FSRS scales it by how established the memory
  // was, so assert the direction the product guarantees, not the factor.
  const lapse = await stabilityShift(page);
  expect(lapse.after).toBeLessThan(lapse.before);
  expect(lapse.after).toBeGreaterThan(0);

  // and the persisted record says the same thing the copy does
  const mem = await storedMemory(page, CONCEPT);
  expect(mem.relearn).toBe(true);
  expect(mem.lapses).toBe(1);
  expect(mem.stability).toBeLessThan(4);
  expect(mem.stability).toBeGreaterThan(0);
  expect(mem.difficulty).toBeGreaterThan(SEED_DIFFICULTY);
  expect(mem.dueAt).not.toBeNull();
  expect(Math.abs((mem.dueAt as number) - (Date.now() + DAY))).toBeLessThan(5 * 60_000);

  // the queue is drained, so the concept is gone until tomorrow and the
  // session continues into its new concept — a lapse still spent the review
  const next = chainedNext([CONCEPT]);
  await expect(page.getByTestId("outcome-continue")).toHaveText(`Learn ${next.title} ↩`);
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(next));
});

test("a corrective completion the day after a lapse puts the concept back on schedule", async ({
  page,
}) => {
  const predict = predictItemByKey("closures.v1");
  const editor = editorItemByKey("closures.v2");
  await seedReviewDue(page, CONCEPT, { vNext: 0, stability: 4 });

  // ?demo=1 mounts the clock controls; the query string rides along through
  // every in-app navigation, so it survives into the second review
  await page.goto("/?demo=1");
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");

  // fail the predict, then take the escape hatch
  await fillPrediction(page, ["nowhere near it"]);
  await checkPredictionAndExpect(
    page,
    new RegExp(`0/${predict.expected.length} lines match`),
  );
  await giveUpButton(page).click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Lapsed.");
  const lapsed = await storedMemory(page, CONCEPT);
  // a drained queue now continues into the day's new concept rather than
  // home, and ?demo=1 rides along like any other in-app navigation. This spec
  // is about what tomorrow does to the lapse, so it goes back to home — where
  // the clock controls live — instead of following the chain onward.
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(`${conceptPath(chainedNext([CONCEPT]))}?demo=1`);
  await page.goto("/?demo=1");
  await expect(page.getByText(/no reviews due · next review/)).toBeVisible();

  // tomorrow: the lapse comes back due, and the variant has rotated
  await page.getByRole("button", { name: "+1 day" }).click();
  await expect(page.locator("#main").getByText(/Reviews due · 1/)).toBeVisible();
  await page.getByTestId("start-reviews").click();
  await expect(page.getByRole("heading", { name: editor.title })).toBeVisible();

  // completing it without reading the answer is the corrective success. It
  // commits at pass time — a relearning item is never rated, because the
  // schedule wouldn't bend to the rating anyway.
  await replaceEditorCode(page, editor.solution);
  await runAndExpect(page, /4\/4 tests passing/);
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
  await expect(page.getByTestId("outcome-title")).toHaveText("Back on schedule.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("corrected — back on the schedule");
  await expect(detail).toContainText(/stability [\d.]+d/);
  await expect(detail).toContainText("next due");

  // The relearning flag clears and the lapse stays on the record. What the
  // stability does here changed with FSRS, on purpose. SM-2 held the shortened
  // value flat, treating the corrective pass as proof of nothing. FSRS credits
  // it as the real review it was, so stability recovers, but from the lapsed
  // value rather than back to where it was before the give-up. The lapse still
  // cost you something, and that's the part worth asserting.
  const mem = await storedMemory(page, CONCEPT);
  expect(mem.relearn).toBe(false);
  expect(mem.lapses).toBe(1);
  expect(mem.stability).toBeGreaterThan(lapsed.stability);
  expect(mem.stability).toBeLessThan(4);
});

test("reading the solution during relearning does not clear the relearning flag", async ({
  page,
}) => {
  const item = editorItemByKey("closures.v2");
  await seedReviewDue(page, CONCEPT, {
    vNext: 1,
    stability: 1.6,
    relearn: true,
    lapses: 1,
  });
  await startDueReview(page);

  // walk the ladder to the answer, then pass with it in front of you
  await page.getByTestId("hint-reveal").click();
  await page.getByTestId("hint-reveal").click();
  await page.getByTestId("hint-reveal").click();
  await expect(page.getByTestId("hint-reveal")).toHaveCount(0);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);

  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
  await expect(page.getByTestId("outcome-title")).toHaveText("Still relearning.");
  await expect(page.getByTestId("outcome-detail")).toContainText(
    "solution revealed — still relearning",
  );

  // Reading the answer grades Again, so it lapses on top of the lapse that put
  // it here. Stability shortens further instead of holding at the seeded 1.6d
  // the way SM-2's flat relearning branch did. The flag surviving is what this
  // test is really for. The stability just backs it up.
  const mem = await storedMemory(page, CONCEPT);
  expect(mem.relearn).toBe(true);
  expect(mem.stability).toBeLessThan(1.6);
  expect(mem.stability).toBeGreaterThan(0);
});
