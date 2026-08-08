import { test, expect } from "@playwright/test";
import { conceptById } from "../src/content/concepts";
import {
  DURABLE_MIN_REPS,
  DURABLE_STABILITY_DAYS,
  HOLDING_STABILITY_DAYS,
} from "../src/engine/tiers";
import {
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedProgress,
} from "./helpers";

// Progressive cue removal, on screen. The unit coverage in
// src/content/cue.test.ts decides what each tier is allowed to say; this
// decides that a review of a durably-held concept really does arrive without
// its name on it, and gets the name back once the answer is in.

const CONCEPT = "closures";
// vNext 1 lands on closures.v2, an editor item the suite can actually solve
const ITEM = "closures.v2";

const concept = () => {
  const c = conceptById(CONCEPT);
  if (!c) throw new Error(`no concept '${CONCEPT}' in the registry`);
  return c;
};

test("a review while the concept is still being learned says everything", async ({
  page,
}) => {
  const c = concept();
  const item = editorItemByKey(ITEM);
  await seedProgress(page, {
    [CONCEPT]: { dueInDays: -1, vNext: 1, stability: 3, reps: 2 },
  });
  await page.goto("/");
  await page.getByTestId("start-reviews").click();

  await expect(page.locator('[data-testid="challenge-bar"]')).toContainText(c.title);
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByTestId("cue-reveal")).toHaveCount(0);
});

test("once it is holding, the bar names the track instead of the concept", async ({
  page,
}) => {
  const c = concept();
  const item = editorItemByKey(ITEM);
  await seedProgress(page, {
    [CONCEPT]: {
      dueInDays: -1,
      vNext: 1,
      stability: HOLDING_STABILITY_DAYS + 2,
      reps: 2,
    },
  });
  await page.goto("/");
  await page.getByTestId("start-reviews").click();

  const bar = page.locator('[data-testid="challenge-bar"]');
  await expect(bar).toContainText("JavaScript review");
  await expect(bar).not.toContainText(c.title);
  // the item is still described at this tier
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
});

test("a durable review arrives blind, and is told what it was afterwards", async ({
  page,
}) => {
  const c = concept();
  const item = editorItemByKey(ITEM);
  await seedProgress(page, {
    [CONCEPT]: {
      dueInDays: -1,
      vNext: 1,
      stability: DURABLE_STABILITY_DAYS + 5,
      reps: DURABLE_MIN_REPS,
    },
  });
  await page.goto("/");
  await page.getByTestId("start-reviews").click();

  const main = page.locator("#main");
  await expect(main).not.toContainText(c.title);
  await expect(main).not.toContainText(c.lessonTitle);
  // the authored title named the mechanism, so it is gone too
  await expect(page.getByRole("heading", { name: item.title })).toHaveCount(0);
  await expect(page.getByTestId("cue-reveal")).toHaveCount(0);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);

  // the exchange for hiding it: now it says what it was
  await expect(page.getByTestId("cue-reveal")).toHaveText(`This tested ${c.title}.`);
});
