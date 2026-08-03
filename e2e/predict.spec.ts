import { test, expect } from "@playwright/test";
import {
  checkPredictionAndExpect,
  fillPrediction,
  predictItemByKey,
  seedReviewDue,
  stabilityShift,
  startDueReview,
} from "./helpers";

// Predict items are the other half of the item mix and share nothing with the
// editor items the rest of the suite drives: no CodeMirror, no test suite, a
// read-only source box and a textarea instead, graded by comparing normalized
// console lines one for one. Everything downstream — the results dock, the
// rating bar, the scheduler — has to treat that pass exactly like an editor
// pass, and that is what these assert.
//
// vNext 0 serves closures.v1, the registry's first predict variant. Expected
// output comes from the registry, which the selftest calibrates against real
// worker execution, so nothing here carries a hand-copied answer.

const CONCEPT = "closures";
const ITEM = "closures.v1";

test("a predict item presents source and a prediction box, never an editor", async ({
  page,
}) => {
  const item = predictItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 0, stability: 4 });
  await startDueReview(page);

  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByText(item.kindLabel, { exact: true })).toBeVisible();
  await expect(page.locator(".cm-content")).toHaveCount(0);
  await expect(page.getByTestId("run-tests")).toHaveCount(0);

  // the source is shown read-only, and the answer goes in a labelled textarea
  await expect(page.getByText(item.code.split("\n")[0], { exact: true })).toBeVisible();
  await expect(page.getByLabel("Your predicted console output")).toBeVisible();
  await expect(page.getByTestId("results-head")).toHaveText("output check");
  await expect(page.getByText(/type your prediction, then Check output/)).toBeVisible();

  // checking with nothing typed grades every line against silence rather than
  // waving it through: one failing row per line the program actually printed
  await checkPredictionAndExpect(
    page,
    new RegExp(`0/${item.expected.length} lines match`),
  );
  await expect(page.getByText("(you typed nothing)")).toHaveCount(item.expected.length);
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);
});

test("a wrong predicted line is diffed, and the corrected pass is scheduled as relearning", async ({
  page,
}) => {
  const item = predictItemByKey(ITEM);
  const wrong = [...item.expected];
  wrong[1] = "k = 0";
  await seedReviewDue(page, CONCEPT, { vNext: 0, stability: 4 });
  await startDueReview(page);

  // one line off: the other four still match, so the grade is per line
  await fillPrediction(page, wrong);
  await checkPredictionAndExpect(
    page,
    new RegExp(`${item.expected.length - 1}/${item.expected.length} lines match`),
  );

  // the diff names both sides the way a predict needs it: what ran vs what you
  // said — the labels appear once, because exactly one line is wrong
  const ran = page.getByText("actual output", { exact: true }).locator("xpath=..");
  const said = page.getByText("you predicted", { exact: true }).locator("xpath=..");
  await expect(ran).toHaveText(`actual output ${item.expected[1]}`);
  await expect(said).toHaveText(`you predicted ${wrong[1]}`);
  await expect(page.getByTestId("rate-bar")).toHaveCount(0);

  // correcting it passes, but the first attempt already failed
  await fillPrediction(page, item.expected);
  await checkPredictionAndExpect(
    page,
    new RegExp(`output matches · ${item.expected.length}/${item.expected.length} lines`),
  );

  await expect(page.getByTestId("rate-note")).toHaveText(
    /assisted recall — the rating is recorded/,
  );
  await expect(page.getByTestId("rate-easy")).not.toContainText("longer");
  await page.getByTestId("rate-easy").click();

  // same contract as the editor path. A failed first attempt grades Again, so
  // the pass is a lapse. Shortened, due tomorrow, no grown interval.
  await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText(
    "passed after failed attempts — scheduled as a lapse",
  );
  await expect(detail).toContainText("confirm it tomorrow");
  await expect(detail).not.toContainText("next due");

  const lapse = await stabilityShift(page);
  expect(lapse.after).toBeLessThan(lapse.before);
  expect(lapse.after).toBeGreaterThan(0);
});

test("an unassisted predict pass earns the full interval, and whitespace is forgiven", async ({
  page,
}) => {
  const item = predictItemByKey(ITEM);
  await seedReviewDue(page, CONCEPT, { vNext: 0, stability: 4 });
  await startDueReview(page);

  // the pane promises normalized whitespace and ignored blank lines: prove it
  // on the very attempt that has to earn full credit
  const sloppy = item.expected.flatMap((line, i) =>
    i === 0 ? [`   ${line.replace(/ /g, "   ")}  `] : ["", line],
  );
  await fillPrediction(page, sloppy);
  await checkPredictionAndExpect(
    page,
    new RegExp(`output matches · ${item.expected.length}/${item.expected.length} lines`),
  );

  await expect(page.getByTestId("rate-note")).toHaveText(
    "easy stretches the next interval further than a plain pass",
  );
  await expect(page.getByTestId("rate-easy")).toContainText("longer");
  await page.getByTestId("rate-easy").click();

  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");
  const detail = page.getByTestId("outcome-detail");
  await expect(detail).toContainText("recalled unaided, rated easy");
  await expect(detail).toContainText("next due");

  const grown = await stabilityShift(page);
  expect(grown.after).toBeGreaterThan(grown.before);
  await expect(page.getByText(/^\+[\d.]+d stability$/)).toBeVisible();
});
