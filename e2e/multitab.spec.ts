import { test, expect } from "@playwright/test";
import {
  LOG_KEY,
  STORAGE_KEY,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  takeRefresher,
} from "./helpers";

// Two tabs of one origin, which the store tests can only approximate: they
// drive the public surface with a second tab's write handed straight in, so
// they never exercise the real `storage` event or the real wholesale save.
//
// Both tabs here are pages of one context, because that is what shares a
// localStorage. Two contexts are two storage partitions and would pass this
// whole file while proving nothing.
//
// The first two fail against the July 27 main, which is the point of them.
// The third does not: the shadow it guards is itself part of the multi-tab
// fix, so the baseline that breaks it is a mutation of the epoch check rather
// than the code that came before.

test("a tab open since before another tab's session does not revert it", async ({
  page,
  context,
}) => {
  const item = editorItemByKey("closures.intro");

  // the idle tab boots first and then sits, which is the state that used to be
  // fatal: it holds a snapshot predating everything the other tab is about to
  // earn, and its next save was a wholesale write of exactly that
  const idle = await context.newPage();
  await idle.goto("/javascript/arrays");
  await takeRefresher(idle);
  await expect(idle.getByTestId("start-challenge")).toBeVisible();

  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /\d+\/\d+ tests passing/);
  await expect(page.getByTestId("outcome-bar")).toBeVisible();

  const earned = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
  expect(
    (JSON.parse(earned as string) as { mem: Record<string, unknown> }).mem.closures,
    "the working tab should have scheduled the concept it just completed",
  ).toBeTruthy();

  await idle.getByTestId("start-challenge").click();
  await replaceEditorCode(idle, "// e2e idle tab keystroke\n");
  await idle.evaluate(() => window.dispatchEvent(new Event("pagehide")));

  const after = await idle.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
  const mem = (JSON.parse(after as string) as { mem: Record<string, unknown> }).mem;
  expect(
    mem.closures,
    "an idle tab's save must not erase another tab's progress",
  ).toBeTruthy();
});

test("a tab picks up another tab's completed review without reloading", async ({
  page,
  context,
}) => {
  // seeded on the context so both tabs boot from the same due queue
  await seedReviewDue(context, "closures", { vNext: 1, stability: 4 });
  const item = editorItemByKey("closures.v2");

  const watcher = await context.newPage();
  await watcher.goto("/");
  await expect(watcher.locator("#main").getByText(/Reviews due · 1/)).toBeVisible();

  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);
  await page.getByTestId("rate-easy").click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");

  // no reload anywhere: the storage event is the only thing that can carry
  // this across, and before it existed the watcher stayed on a drained queue
  await expect(watcher.locator("#main").getByText(/Reviews due · 1/)).toBeHidden();
});

test("a reset in one tab is not undone by the other tab's shadow", async ({
  page,
  context,
}) => {
  await seedReviewDue(context, "closures", { vNext: 1, stability: 4 });
  const item = editorItemByKey("closures.v2");

  const other = await context.newPage();
  await other.goto("/javascript/arrays");
  await takeRefresher(other);
  await expect(other.getByTestId("start-challenge")).toBeVisible();

  // tab one earns a record, so its shadow has something to restore
  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);
  await page.getByTestId("rate-easy").click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");
  await page.getByTestId("outcome-continue").click();

  const logged = await page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? ((JSON.parse(raw) as { records?: unknown[] }).records ?? []).length : 0;
  }, LOG_KEY);
  expect(logged, "the completed review should be on the log before the reset").toBe(1);

  // tab two erases everything the learner asked to be rid of
  await other.getByRole("button", { name: "Progress & privacy" }).click();
  const reset = other.getByRole("button", {
    name: /Reset progress|Click again to erase/,
  });
  await reset.click();
  await expect(reset).toHaveText("Click again to erase everything");
  await reset.click();
  await expect(other.getByText("Progress reset.")).toBeVisible();

  // tab one now writes again. Its shadow still holds the wiped record, and
  // without the epoch handover it would helpfully put it back.
  await page.goto("/javascript/arrays");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await replaceEditorCode(page, "// e2e post-reset keystroke\n");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));

  const survived = await page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? ((JSON.parse(raw) as { records?: unknown[] }).records ?? []).length : 0;
  }, LOG_KEY);
  expect(survived, "a wipe must not be undone by a tab that still remembers").toBe(0);

  const snap = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
  const mem = snap
    ? ((JSON.parse(snap) as { mem?: Record<string, unknown> }).mem ?? {})
    : {};
  expect(mem.closures, "the wiped schedule must stay wiped").toBeUndefined();
});
