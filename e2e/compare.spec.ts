import { test, expect } from "@playwright/test";
import {
  compareItemByKey,
  seedReviewDue,
  startDueReview,
  variantIndexOf,
} from "./helpers";

// Compare items are the third pane in the item mix and share nothing with the
// other two: no editor, no prediction box, no sandbox run. Two read-only source
// panes and a radio group, graded locally against the keyed option. What that
// buys — and what these assert — is that the expert explanation stays sealed
// until the answer is right, that a wrong pick never names the right one, and
// that the selection persists like any other draft.
//
// The item and its answer key come from the registry, which the selftest
// calibrates by executing both sides, so nothing here carries a copied answer.

const ITEM = "closures.v4";
const { conceptId: CONCEPT, index: V_INDEX } = variantIndexOf(ITEM);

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

test("a wrong claim fails without revealing the right one, and the debrief stays sealed", async ({
  page,
}) => {
  const item = compareItemByKey(ITEM);
  const wrong = item.options.find((o) => !o.correct)!;
  const right = item.options.find((o) => o.correct)!;
  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await page.getByRole("radio", { name: optionLabel(wrong.text) }).check();
  await page.getByRole("button", { name: /Check answer/ }).click();

  await expect(page.getByTestId("results-head")).toHaveText("not it yet");
  await expect(page.getByText(/walk both versions again/)).toBeVisible();

  // the expert read is the reward for being right; it must not be on screen
  await expect(page.getByTestId("debrief")).toHaveCount(0);
  // and nothing the failure rendered may name the right claim. The option list
  // itself still shows every claim, so this checks the results dock's own text
  // rather than the page: the assertion is that the grader stayed quiet. Read
  // the whole dock, not the verdict's siblings — the verdict now sits inside a
  // status band, and a sibling walk would only cover that band.
  const dockText = await page.getByTestId("results-dock").allInnerTexts();
  expect(dockText.join(" ")).not.toContain(optionLabel(right.text));
  expect(dockText.join(" ")).not.toContain(right.id);

  // still answerable — a wrong pick locks nothing
  await expect(page.getByRole("radio", { name: optionLabel(right.text) })).toBeEnabled();
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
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
