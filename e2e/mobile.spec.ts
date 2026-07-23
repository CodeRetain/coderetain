import { test, expect, type Page } from "@playwright/test";
import { editorItemByKey, replaceEditorCode, runAndExpect, seedReviewDue, startDueReview } from "./helpers";

// 320px is the narrow-phone floor the review bars were rebuilt for: the
// buttons and the mono explainer must wrap onto their own rows instead of
// clipping against the viewport edge. The review itself is driven at desktop
// width (Playwright's center-point clicks can't reach the editor through the
// stacked 320px layout's nested scroll containers — see the session log),
// then the viewport squeezes to 320px with the bars mounted, which is the
// same relayout a rotating phone performs.

async function expectInsideViewport(page: Page, testId: string): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  expect(box, `${testId} should render`).not.toBeNull();
  expect(box!.x, `${testId} starts inside the viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${testId} ends inside the viewport`).toBeLessThanOrEqual(321);
}

test("rating and outcome bars wrap at 320px without horizontal overflow", async ({ page }) => {
  const item = editorItemByKey("closures.v2");
  await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });
  await startDueReview(page);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests 4\/4 passing/);
  const rateBar = page.getByTestId("rate-bar");
  await expect(rateBar).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });

  // nothing hidden beyond the bar's own edge
  expect(await rateBar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await expectInsideViewport(page, "rate-hard");
  await expectInsideViewport(page, "rate-easy");
  await expectInsideViewport(page, "rate-note");
  // it wrapped: the explainer sits on a lower row than the leading label
  const label = await page.getByText("All green. Rate the recall:").boundingBox();
  const note = await page.getByTestId("rate-note").boundingBox();
  expect(note!.y).toBeGreaterThan(label!.y);
  // and the document itself gained no sideways scroll
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(0);

  await page.getByTestId("rate-hard").click();
  const outcomeBar = page.getByTestId("outcome-bar");
  await expect(outcomeBar).toBeVisible();
  expect(await outcomeBar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await expectInsideViewport(page, "outcome-detail");
  await expectInsideViewport(page, "outcome-continue");
});
