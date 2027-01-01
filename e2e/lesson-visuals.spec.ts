import { test, expect, type Page } from "@playwright/test";
import type { LessonBlock } from "../src/types";
import { traceLogs } from "../src/lib/trace";
import { conceptById, conceptPath, takeRefresher } from "./helpers";

// The stepper and the queue sandbox, as a reader meets them. That their
// content is true of React is the selftest's job, not this one's.
const concept = conceptById("r-batch");
const block = concept.lessonBody.find(
  (b): b is Extract<LessonBlock, { kind: "trace" }> => b.kind === "trace",
)!;
const logs = traceLogs(block);

async function openTrace(page: Page, prediction: string) {
  await page.goto(conceptPath(concept));
  await takeRefresher(page);
  const trace = page.getByTestId("trace");
  await expect(trace.getByRole("button", { name: "Step through it" })).toBeDisabled();
  await trace.getByRole("textbox").fill(prediction);
  await trace.getByRole("button", { name: "Step through it" }).click();
  return trace;
}

test("the stepper opens on a prediction and walks to the end by keyboard", async ({
  page,
}) => {
  const trace = await openTrace(page, logs.join("\n"));
  const lane = (id: string) => trace.locator(`[data-lane="${id}"]`);
  const next = trace.getByRole("button", { name: "Next" });
  await expect(next).toBeFocused();
  await expect(trace).toContainText(`step 1 of ${block.steps.length}`);
  await expect(lane("r2")).toContainText("not yet");

  // the learner clicks the lesson's own button, and focus survives it going
  await page.keyboard.press("ArrowRight");
  await expect(lane("screen")).toContainText("not yet");
  await page.keyboard.press("ArrowRight");
  await lane("screen").getByRole("button", { name: "0" }).click();
  await expect(next).toBeFocused();
  await expect(lane("queue").getByRole("listitem")).toHaveCount(1);

  // the second render exists before the screen shows it
  const returned = block.steps.findIndex((s) => s.id === "return-2");
  for (let i = 3; i < returned; i++) await page.keyboard.press("ArrowRight");
  await expect(lane("returned")).toContainText("<button>1</button>");
  await expect(lane("screen")).toContainText("0");
  await page.keyboard.press("ArrowRight");
  await expect(lane("screen")).toContainText("1");

  // the last step stays put when stepped past
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(trace).toContainText(
    `step ${block.steps.length} of ${block.steps.length}`,
  );
  await expect(lane("r1")).toContainText("count = 0");
  await expect(trace.getByText("as you predicted")).toHaveCount(logs.length);
});

test("a wrong prediction is shown beside the line it missed", async ({ page }) => {
  const trace = await openTrace(page, [...logs.slice(0, -1), "wrong"].join("\n"));
  for (let i = 1; i < block.steps.length; i++) await page.keyboard.press("ArrowRight");
  await expect(trace.getByText("as you predicted")).toHaveCount(logs.length - 1);
  await expect(trace.getByText("you predicted: wrong")).toBeVisible();
});

test("the queue needs a new prediction after every change", async ({ page }) => {
  await page.goto(conceptPath(concept));
  await takeRefresher(page);
  const queue = page.getByTestId("queue");
  const walk = queue.getByTestId("queue-walk");
  const guess = queue.getByRole("textbox");
  const go = queue.getByRole("button", { name: "Walk queue" });

  await expect(go).toBeDisabled();
  await guess.fill("11");
  await go.click();
  await expect(walk).toContainText("✓ You predicted 11");
  await expect(walk.locator("s")).toHaveCount(3);

  await queue
    .getByRole("group", { name: "Set call 3" })
    .getByRole("button", { name: "(c) => c + 10" })
    .click();
  await expect(walk).toBeHidden();
  await expect(guess).toHaveValue("");
  await guess.fill("11");
  await page.keyboard.press("Enter");
  await expect(walk).toContainText("✗ You predicted 11");
  await expect(walk).toContainText("The button shows 18");
  await expect(walk.locator("s")).toHaveCount(0);

  await queue.getByRole("button", { name: "Move call 3 up" }).click();
  await expect(walk).toBeHidden();
  await expect(queue.getByRole("status").first()).toContainText("moved to 2 of 4");
});

test("on a phone the stepper stacks and nothing overflows the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const trace = await openTrace(page, "x");
  const code = await trace.locator("pre").boundingBox();
  const lane = await trace.locator("[data-lane]").first().boundingBox();
  expect(lane!.y).toBeGreaterThan(code!.y + code!.height);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
