import { test, expect } from "@playwright/test";
import {
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  storedMemory,
} from "./helpers";

// The passed-but-unrated hole: a normal review's pass commits nothing until
// the hard/easy rating (store.ts finishReview/rate), so a reload in that
// window used to lose the review outright — no mem advance, no ReviewRecord
// — while the passing draft survived to be handed back on the item's next
// rotation. This drives the fix through a real reload: real localStorage, a
// real navigation, a real worker — review-integrity.spec.ts's discipline,
// applied to the defect that motivated this whole feature.
//
// "The URL still decides the first view" (router/routes.ts) is binding, so a
// reload lands on home, not back inside the challenge. Both ways back in are
// covered here: the natural one (home's own due-review entry point, which
// resumes without the learner ever seeing an affordance) and the explicit
// one (the resume banner).

const CONCEPT = "closures";

test("a pass survives a reload and lands back on the rate prompt for the same item", async ({
  page,
}) => {
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  const item = editorItemByKey("closures.v2");

  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  await expect(page.getByTestId("rate-bar")).toBeVisible();

  // the bug this closes: nothing is recorded yet, on purpose
  const beforeReload = await storedMemory(page, CONCEPT);
  expect(beforeReload.reps).toBe(2);

  await page.reload();

  // lands on home — the resume banner offers the pass back explicitly
  await expect(page.getByTestId("resume-banner")).toBeVisible();

  // and the natural path back in resumes it too, with no banner involved:
  // the concept is still due, so home's own entry point re-enters it
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await expect(page.getByTestId("rate-bar")).toBeVisible();
  await expect(page.getByTestId("results-head")).toHaveText(
    "passed before the reload — rate it below",
  );

  await page.getByTestId("rate-easy").click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");

  const after = await storedMemory(page, CONCEPT);
  expect(after.reps).toBe(3); // exactly one mem advance
  expect(after.dueAt).toBeGreaterThan(Date.now()); // no longer due
});

test("the resume banner re-enters the same pass directly", async ({ page }) => {
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  const item = editorItemByKey("closures.v2");

  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);
  await expect(page.getByTestId("rate-bar")).toBeVisible();

  await page.reload();
  await page.getByTestId("resume-open-item").click();

  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await expect(page.getByTestId("rate-bar")).toBeVisible();

  await page.getByTestId("rate-easy").click();
  await expect(page.getByTestId("outcome-title")).toHaveText("Retained.");

  const after = await storedMemory(page, CONCEPT);
  expect(after.reps).toBe(3);
});

test("dismissing the resume banner discards the pass — it does not resurface", async ({
  page,
}) => {
  await seedReviewDue(page, CONCEPT, { vNext: 1, stability: 4 });
  const item = editorItemByKey("closures.v2");

  await page.goto("/");
  await page.getByTestId("start-reviews").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests \d+\/\d+ passing/);

  await page.reload();
  await expect(page.getByTestId("resume-banner")).toBeVisible();
  await page.getByTestId("dismiss-open-item").click();
  await expect(page.getByTestId("resume-banner")).toBeHidden();

  // the concept is still due (dismissing a resume offer is not rating it),
  // but re-entering it now starts over rather than serving the old pass —
  // asserted on the editor itself, since that is what the learner sees
  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await expect(page.getByTestId("rate-bar")).toBeHidden();
  await expect(page.getByTestId("results-head")).toHaveText("tests — not run yet");
  await expect(page.locator(".cm-content")).toContainText(
    item.stub.split("\n").filter(Boolean)[0].trim().slice(0, 40),
  );
});
