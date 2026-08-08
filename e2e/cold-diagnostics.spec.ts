import { test, expect, type Page } from "@playwright/test";
import { conceptById } from "../src/content/concepts";
import type { Concept, MemoryState } from "../src/types";
import {
  STORAGE_KEY,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  takeRefresher,
} from "./helpers";

// Testing out of a refresher, end to end. The unit coverage in
// src/state/store-cold.test.ts decides what each route is worth to the
// scheduler; this decides what a learner sees and whether the lesson is
// genuinely off screen while the measurement is being taken.
//
// docs/cold-diagnostics.md is the design record both are checked against.

const CONCEPT = "closures";
/** conceptById returns undefined for an unknown id; this one is shipped. */
const concept = (): Concept => {
  const c = conceptById(CONCEPT);
  if (!c) throw new Error(`no concept '${CONCEPT}' in the registry`);
  return c;
};

const memOf = (page: Page, id: string): Promise<MemoryState | undefined> =>
  page.evaluate(
    ([k, conceptId]) => {
      const raw = localStorage.getItem(k);
      if (!raw) return undefined;
      return (JSON.parse(raw) as { mem: Record<string, MemoryState> }).mem[conceptId];
    },
    [STORAGE_KEY, id] as const,
  );

test("an unstarted concept asks the question before it answers it", async ({ page }) => {
  const c = concept();
  await page.goto("/javascript/closures");

  // the concept's name, not the lessonTitle that states the mechanism
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.title);
  await expect(page.getByTestId("test-what-i-remember")).toBeVisible();
  // nothing of the lesson is on the page yet
  await expect(page.getByText(c.lessonTitle, { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("start-challenge")).toHaveCount(0);

  await page.getByTestId("refresh-first").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page.getByTestId("start-challenge")).toBeVisible();
});

test("testing first opens the challenge cold, with the refresher one click away", async ({
  page,
}) => {
  const item = editorItemByKey("closures.intro");
  await page.goto("/javascript/closures");
  await page.getByTestId("test-what-i-remember").click();

  await expect(page.getByTestId("challenge-mode")).toHaveText("cold");
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();

  await page.getByTestId("open-refresher").click();
  await expect(page).toHaveURL("/javascript/closures");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(concept().lessonTitle);
});

test("a clean cold pass books its first review further out than a read-then-pass", async ({
  page,
}) => {
  const item = editorItemByKey("closures.intro");

  await page.goto("/javascript/closures");
  await page.getByTestId("test-what-i-remember").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
  await expect(page.locator("#main")).toContainText("without the lesson");
  const cold = await memOf(page, CONCEPT);

  // same concept, same item, same solution — read first this time
  await page.evaluate(() => localStorage.clear());
  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("first pass");
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  const warm = await memOf(page, CONCEPT);

  expect(cold!.stability).toBeGreaterThan(warm!.stability);
  expect(cold!.dueAt!).toBeGreaterThan(warm!.dueAt!);
});

test("a cold miss opens the refresher and does not hand back the same item", async ({
  page,
}) => {
  const c = concept();
  await page.goto("/javascript/closures");
  await page.getByTestId("test-what-i-remember").click();

  // submit the stub: it fails its own suite by construction
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  await expect(page.getByTestId("cold-miss")).toBeVisible();

  await page.getByTestId("open-refresher").click();
  // the refresher opens straight onto the lesson, no second choice
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);

  await page.getByTestId("start-challenge").click();
  // a different item, because the intro's answer has just been read
  await expect(page.getByRole("heading", { name: c.intro.title })).toHaveCount(0);
});
