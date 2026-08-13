import { test, expect } from "@playwright/test";
import {
  chainedNext,
  compareItemByKey,
  conceptPath,
  seedReviewDue,
  startDueReview,
  variantIndexOf,
} from "./helpers";

// Compare items are the third pane in the item mix and share nothing with the
// other two: no editor, no prediction box, no sandbox run. Two read-only source
// panes and a radio group, graded locally against the keyed option. What that
// buys — and what these assert — is that the expert explanation stays sealed
// until a real pick is checked, that grading it locks the item for that
// serving either way, and that an unchecked selection persists like any other
// draft.
//
// The item and its answer key come from the registry, which the selftest
// calibrates by executing both sides, so nothing here carries a copied answer.

const ITEM = "closures.v4";
const { conceptId: CONCEPT, index: V_INDEX } = variantIndexOf(ITEM);
const GIVE_UP = "Mark lapsed — reschedule";

const optionLabel = (text: { s: string }[]) => text.map((p) => p.s).join("");

test("a compare item presents both versions and a claim list, never an editor", async ({
  page,
}) => {
  const item = compareItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByText(item.kindLabel, { exact: true })).toBeVisible();
  await expect(page.locator(".cm-content")).toHaveCount(0);
  await expect(page.getByLabel("Your predicted console output")).toHaveCount(0);

  // both sides are shown, labelled, read-only
  await expect(page.getByText(item.a.label, { exact: true })).toBeVisible();
  await expect(page.getByText(item.b.label, { exact: true })).toBeVisible();

  // one radio per claim, none selected, and the dock says how this is graded
  const radios = page.getByRole("radio");
  await expect(radios).toHaveCount(item.options.length);
  await expect(radios.first()).not.toBeChecked();
  await expect(page.getByText(/graded locally, no code runs/)).toBeVisible();
  await expect(page.getByTestId("debrief")).toHaveCount(0);
});

test("the check is unavailable until a claim is picked", async ({ page }) => {
  const item = compareItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  const check = page.getByRole("button", { name: /Check answer/ });
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("results-head")).toHaveText("answer not checked yet");

  // picking one enables it, and nothing has been graded yet
  await page.getByRole("radio", { name: optionLabel(item.options[0].text) }).check();
  await expect(check).toBeEnabled();
  await expect(page.getByTestId("results-head")).toHaveText("answer not checked yet");
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
});

test("a wrong claim opens the expert read, locks the item, and give up is the way forward", async ({
  page,
}) => {
  const item = compareItemByKey(ITEM);
  const wrong = item.options.find((o) => !o.correct)!;
  const right = item.options.find((o) => o.correct)!;
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await page.getByRole("radio", { name: optionLabel(wrong.text) }).check();
  await page.getByRole("button", { name: /Check answer/ }).click();

  await expect(page.getByTestId("results-head")).toHaveText(
    "not it — the expert read is open above",
  );
  const debrief = page.getByTestId("debrief");
  await expect(debrief).toBeVisible();
  await expect(debrief).toContainText(
    item.explain.paras[0]
      .map((p) => p.s)
      .join("")
      .slice(0, 40),
  );
  // the grading verdict itself still doesn't blurt the right claim inline —
  // the debrief is a deliberate reveal, not a leak. It lives in a different
  // subtree (ComparePane, not ResultsDock), so this checks the dock's own
  // text rather than the page as a whole.
  const dockText = await page.getByTestId("results-dock").allInnerTexts();
  expect(dockText.join(" ")).not.toContain(optionLabel(right.text));
  expect(dockText.join(" ")).not.toContain(right.id);

  // locked either way — the debrief already named the right claim, so a
  // second pick would be reading comprehension, not recall
  await expect(page.getByRole("radio", { name: optionLabel(wrong.text) })).toBeDisabled();
  await expect(page.getByRole("radio", { name: optionLabel(right.text) })).toBeDisabled();
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);

  // review already has a forward path for a graded miss, unaffected by the
  // lock: give up is offered the moment a result fails
  const giveUp = page.getByRole("button", { name: GIVE_UP });
  await expect(giveUp).toBeVisible();
  await giveUp.click();

  // the debrief survives the resolution — it was never a reward reserved for
  // a pass, and give up doesn't navigate away on its own
  await expect(debrief).toBeVisible();
  await expect(page.getByTestId("outcome-title")).toHaveText("Lapsed.");
  const next = chainedNext([CONCEPT]);
  await expect(page.getByTestId("outcome-continue")).toHaveText(`Learn ${next.title} ↩`);
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(next));
});

test("the correct claim passes and opens the expert read", async ({ page }) => {
  const item = compareItemByKey(ITEM);
  const right = item.options.find((o) => o.correct)!;
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await page.getByRole("radio", { name: optionLabel(right.text) }).check();
  await page.getByRole("button", { name: /Check answer/ }).click();

  await expect(page.getByTestId("results-head")).toHaveText(
    "correct — the expert read is open above",
  );
  const debrief = page.getByTestId("debrief");
  await expect(debrief).toBeVisible();
  await expect(debrief).toContainText(
    item.explain.paras[0]
      .map((p) => p.s)
      .join("")
      .slice(0, 40),
  );

  // the options lock once it is answered, so the panel can't be re-earned
  await expect(page.getByRole("radio").first()).toBeDisabled();
  // and the pass reaches the scheduler exactly like any other kind
  await expect(page.getByTestId("rate-bar")).toBeVisible();
});

test("the selection persists across a reload, like any other draft", async ({ page }) => {
  const item = compareItemByKey(ITEM);
  const wrong = item.options.find((o) => !o.correct)!;
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  const chosen = page.getByRole("radio", { name: optionLabel(wrong.text) });
  await chosen.check();
  await expect(chosen).toBeChecked();

  // the selection is a draft, and draft saves are debounced — flush the
  // pending write the way a closing tab does rather than waiting out the timer
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));

  // a mid-attempt reload lands on home with the queue intact; re-enter it
  await page.reload();
  await startDueReview(page);

  await expect(page.getByRole("radio", { name: optionLabel(wrong.text) })).toBeChecked();
});
