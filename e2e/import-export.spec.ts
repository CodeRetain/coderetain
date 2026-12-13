import { readFile } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import type { MemoryState, ReviewRecord, Streak } from "../src/types";
import { SCHEMA_VERSION } from "../src/state/persistence";
import {
  LOG_KEY,
  STORAGE_KEY,
  chainedNext,
  conceptPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  startDueReview,
  takeRefresher,
} from "./helpers";

// localStorage is the only copy of a learner's progress, so the backup file is
// the only thing standing between a cleared site-data dialog and starting over.
// This drives the whole contract: earn real progress, download it, erase
// everything, restore it, and prove what came back is what went in — schedule,
// history, streak, and the unsaved draft alike.

const CONCEPT = "closures";
const DRAFT_CONCEPT = "arrays";
const MARKER = "// e2e round-trip marker 8801";

interface Snapshot {
  mem: Record<string, MemoryState>;
  streak: Streak;
  drafts: Record<string, string>;
  clockOffset: number;
}

interface Envelope {
  schemaVersion: number;
  exportedAt: string;
  state: Snapshot;
  log?: ReviewRecord[];
}

const readSnapshot = (page: Page): Promise<Snapshot | null> =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  }, STORAGE_KEY);

const readLog = (page: Page): Promise<ReviewRecord[]> =>
  page.evaluate((k) => {
    const raw = localStorage.getItem(k);
    return raw ? ((JSON.parse(raw) as { records: ReviewRecord[] }).records ?? []) : [];
  }, LOG_KEY);

const openSettings = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Progress & privacy" }).click();
  await expect(page.getByRole("dialog", { name: "Your progress" })).toBeVisible();
};

test("progress survives export, reset, and re-import", async ({ page }) => {
  const review = editorItemByKey("closures.v2");
  const draftStub = editorItemByKey("arrays.intro").stub;
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });

  // ---- earn something worth backing up: a completed review writes memory,
  // a log record, and a streak day
  await startDueReview(page);
  await replaceEditorCode(page, review.solution);
  await runAndExpect(page, /4\/4 tests passing/);
  await page.getByTestId("rate-easy").click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");
  // the drained queue continues into the day's new concept; this spec is
  // about the backup, so it steps back to home rather than following on
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(chainedNext([CONCEPT])));
  await page.goto("/");
  await expect(page.getByText("streak 1d")).toBeVisible();

  // ---- plus an in-flight draft on a second concept
  await page.goto(`/javascript/${DRAFT_CONCEPT}`);
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await replaceEditorCode(page, `${MARKER}\n${draftStub}`);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.goto("/");

  const before = await readSnapshot(page);
  const logBefore = await readLog(page);
  expect(before).not.toBeNull();
  expect(Object.keys(before!.mem)).toEqual([CONCEPT]);
  expect(logBefore).toHaveLength(1);

  // ---- export
  await openSettings(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export backup" }).click(),
  ]);
  await expect(page.getByText("Progress downloaded.")).toBeVisible();
  expect(download.suggestedFilename()).toMatch(
    /^coderetain-progress-\d{4}-\d{2}-\d{2}\.json$/,
  );

  const backupPath = await download.path();
  const backup = await readFile(backupPath, "utf8");
  const env = JSON.parse(backup) as Envelope;

  // The file carries the live state, not a summary of it. The version is read
  // from the source rather than pinned to a literal: what matters is that the
  // export stamps the schema the app is actually writing, and a bump is a
  // deliberate migration that persistence's own tests cover.
  expect(env.schemaVersion).toBe(SCHEMA_VERSION);
  expect(Number.isNaN(Date.parse(env.exportedAt))).toBe(false);
  expect(env.state.mem).toEqual(before!.mem);
  expect(env.state.streak).toEqual(before!.streak);
  expect(env.state.drafts).toEqual(before!.drafts);
  expect(env.log).toEqual(logBefore);
  expect(env.log?.[0].conceptId).toBe(CONCEPT);
  expect(env.log?.[0].rating).toBe("easy");

  // ---- erase everything (two clicks, never one)
  const reset = page.getByRole("button", { name: /Reset progress|Click again to erase/ });
  await reset.click();
  await expect(reset).toHaveText("Click again to erase everything");
  await reset.click();
  await expect(page.getByText("Progress reset.")).toBeVisible();

  // no snapshot at all until the next real save: an empty one left behind
  // would read to another open tab as progress to merge into, not a reset
  expect(await readSnapshot(page)).toBeNull();
  expect(await readLog(page)).toEqual([]);
  await expect(page.getByText("streak 0d")).toBeVisible();

  // gone from the UI too: the lesson offers a first pass and the draft is dead
  await page.goto(`/javascript/${DRAFT_CONCEPT}`);
  await takeRefresher(page);
  await expect(page.getByTestId("start-challenge")).toHaveText(/Start the challenge/);
  await page.getByTestId("start-challenge").click();
  await expect(page.locator(".cm-content")).not.toContainText(MARKER);
  await page.goto("/");

  // ---- restore from the file that was actually downloaded
  await openSettings(page);
  page.once("dialog", (d) => void d.accept());
  await page.locator('input[type="file"]').setInputFiles({
    name: download.suggestedFilename(),
    mimeType: "application/json",
    buffer: Buffer.from(backup, "utf8"),
  });
  await expect(page.getByText("Imported 1 progress record.")).toBeVisible();

  // ---- and it is the same progress, byte for byte where it matters
  const after = await readSnapshot(page);
  expect(after!.mem).toEqual(before!.mem);
  expect(after!.streak).toEqual(before!.streak);
  expect(after!.drafts).toEqual(before!.drafts);
  expect(await readLog(page)).toEqual(logBefore);

  // visible again, not just present in storage
  await expect(page.getByText("streak 1d")).toBeVisible();
  await page.goto(`/javascript/${DRAFT_CONCEPT}`);
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.locator(".cm-content")).toContainText(MARKER);

  await page.goto(`/javascript/${CONCEPT}`);
  await takeRefresher(page);
  await expect(page.getByTestId("start-challenge")).toHaveText(/Practice the challenge/);
});

test("a file that isn't a backup is refused without touching live progress", async ({
  page,
}) => {
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  await page.goto("/");
  const before = await readSnapshot(page);

  await openSettings(page);
  page.once("dialog", (d) => void d.accept());
  await page.locator('input[type="file"]').setInputFiles({
    name: "not-a-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from("{ this is not json", "utf8"),
  });

  await expect(page.getByRole("alert")).toHaveText("That file isn't valid JSON.");
  expect((await readSnapshot(page))?.mem).toEqual(before!.mem);
});
