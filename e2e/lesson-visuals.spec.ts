import { test, expect, type Page } from "@playwright/test";
import type { LessonBlock } from "../src/types";
import { traceLogs } from "../src/lib/trace";
import { conceptById, conceptPath, takeRefresher } from "./helpers";

// The pictures, the stepper and the queue sandbox, as a reader meets them. That their
// content is true of React is the selftest's job, not this one's.
const concept = conceptById("r-batch");
const block = concept.lessonBody.find(
  (b): b is Extract<LessonBlock, { kind: "trace" }> => b.kind === "trace",
)!;
const logs = traceLogs(block);

async function openTrace(page: Page) {
  await page.goto(conceptPath(concept));
  await takeRefresher(page);
  return page.getByTestId("trace");
}

test("the stepper asks for nothing and walks to the end by keyboard", async ({
  page,
}) => {
  const trace = await openTrace(page);
  const lane = (id: string) => trace.locator(`[data-lane="${id}"]`);
  const next = trace.getByRole("button", { name: "Next" });
  await next.focus();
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
  const log = trace.getByRole("log");
  for (const line of logs) await expect(log).toContainText(line);
});

test("the queue walks without a guess, and clears after every change", async ({
  page,
}) => {
  await page.goto(conceptPath(concept));
  await takeRefresher(page);
  const queue = page.getByTestId("queue");
  const walk = queue.getByTestId("queue-walk");
  const guess = queue.getByRole("textbox");
  const go = queue.getByRole("button", { name: "Walk queue" });

  await go.click();
  await expect(walk).toContainText("The button shows 11");
  await expect(walk).not.toContainText("You guessed");
  await guess.fill("11");
  await go.click();
  await expect(walk).toContainText("✓ You guessed 11");
  await expect(walk.locator("s")).toHaveCount(3);

  await queue
    .getByRole("group", { name: "Set call 3" })
    .getByRole("button", { name: "(c) => c + 10" })
    .click();
  await expect(walk).toBeHidden();
  await expect(guess).toHaveValue("");
  await guess.fill("11");
  await page.keyboard.press("Enter");
  await expect(walk).toContainText("✗ You guessed 11");
  await expect(walk).toContainText("The button shows 18");
  await expect(walk.locator("s")).toHaveCount(0);

  await queue.getByRole("button", { name: "Move call 3 up" }).click();
  await expect(walk).toBeHidden();
  await expect(queue.getByRole("status").first()).toContainText("moved to 2 of 4");
});

test("on a phone the stepper stacks and nothing overflows the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const trace = await openTrace(page);
  const code = await trace.locator("pre").boundingBox();
  const lane = await trace.locator("[data-lane]").first().boundingBox();
  expect(lane!.y).toBeGreaterThan(code!.y + code!.height);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

for (const id of ["closures", "r-batch", "r-cleanup"])
  test(`${id} opens with a picture that plays to the end and asks for nothing`, async ({
    page,
  }) => {
    const c = conceptById(id);
    const b = c.lessonBody[0] as Extract<LessonBlock, { kind: "scene" }>;
    const steps = b.views[0].steps;
    await page.clock.install();
    await page.goto(conceptPath(c));
    await takeRefresher(page);
    const scene = page.getByTestId("scene");
    await expect(scene.getByRole("textbox")).toHaveCount(0);

    // nothing moves until the reader asks
    await page.clock.runFor(30_000);
    await expect(scene).toContainText(`1 of ${steps.length}`);
    await scene.getByRole("button", { name: "Play" }).click();
    await expect(scene).toContainText(`2 of ${steps.length}`);
    // a step at a time: each timer starts only once the step before it has drawn
    await expect(async () => {
      await page.clock.fastForward(10_000);
      await expect(scene).toContainText(`${steps.length} of ${steps.length}`, {
        timeout: 200,
      });
    }).toPass();
    await scene.getByRole("button", { name: "Replay" }).click();
    await expect(scene).toContainText(`1 of ${steps.length}`);

    // stepping by hand stops it playing
    await scene.getByRole("button", { name: "Next" }).click();
    await page.clock.runFor(30_000);
    await expect(scene).toContainText(`2 of ${steps.length}`);
  });

test("the cleanup picture shows the leak when there is no cleanup", async ({ page }) => {
  await page.goto(conceptPath(conceptById("r-cleanup")));
  await takeRefresher(page);
  const scene = page.getByTestId("scene");
  await scene.getByRole("button", { name: "Without cleanup" }).click();
  for (let i = 0; i < 3; i++) await scene.getByRole("button", { name: "Next" }).click();
  await expect(scene).toContainText("Open connections: 2");
  await expect(scene.locator('[data-lamp="leaked"]')).toHaveCount(2);
  await scene.getByRole("button", { name: "With cleanup", exact: true }).click();
  await expect(scene).toContainText("Open connections: 1");
});
