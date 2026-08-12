import { test, expect } from "@playwright/test";
import {
  editorItemByKey,
  runAndExpect,
  replaceEditorCode,
  seedReviewDue,
  startDueReview,
  variantIndexOf,
} from "./helpers";

// The debrief is an editor item's post-pass "compare with an expert solution"
// panel. Its whole contract is when it appears: showing it before the pass
// would hand over a working answer, and the selftest already guarantees the
// code inside it passes the item's own suite. So what a browser has to confirm
// is the gate — sealed while the attempt is live, open once it is over — and
// that the panel survives being scrolled to alongside the hint ladder.

const ITEM = "js-checkpoint.v1";
const { conceptId: CONCEPT, index: V_INDEX } = variantIndexOf(ITEM);

test("the expert solution stays sealed until the item is passed", async ({ page }) => {
  const item = editorItemByKey(ITEM);
  expect(item.debrief, `${ITEM} should ship a debrief`).toBeTruthy();

  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByTestId("debrief")).toHaveCount(0);

  // a failing attempt is still an attempt: nothing opens
  await replaceEditorCode(page, item.stub);
  await runAndExpect(page, new RegExp(`\\d+/${item.tests.length} tests passing`));
  await expect(page.getByTestId("results-head")).not.toHaveText(
    `${item.tests.length}/${item.tests.length} tests passing`,
  );
  await expect(page.getByTestId("debrief")).toHaveCount(0);
});

test("passing opens the expert solution, with the expert's code in it", async ({
  page,
}) => {
  const item = editorItemByKey(ITEM);
  const debrief = item.debrief!;

  await seedReviewDue(page, CONCEPT, { vNext: V_INDEX, stability: 4 });
  await startDueReview(page);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(
    page,
    new RegExp(`${item.tests.length}/${item.tests.length} tests passing`),
  );

  const panel = page.getByTestId("debrief");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("compare with an expert solution");
  await expect(panel).toContainText(
    debrief.paras[0]
      .map((p) => p.s)
      .join("")
      .slice(0, 40),
  );

  // the expert's alternative is shown, and it is not the solution just written
  const shown = (await panel.innerText()).replace(/\s+/g, " ");
  const expert = debrief.code!.replace(/\s+/g, " ");
  expect(shown).toContain(expert.slice(0, 60));
  expect(expert).not.toBe(item.solution.replace(/\s+/g, " "));

  // it sits with the hint ladder rather than replacing the results dock
  await expect(page.getByTestId("results-head")).toBeVisible();
  await expect(page.getByTestId("rate-bar")).toBeVisible();
});
