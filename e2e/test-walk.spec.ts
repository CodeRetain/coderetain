import { test, expect } from "@playwright/test";
import {
  conceptById,
  conceptPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
} from "./helpers";

// "Test what I know": walking a whole track's cold challenges concept to
// concept from the track page (docs/audience-expansion-plan.md E2/E10), an
// orchestration layer over the single-concept cold mechanics end-to-end'd in
// cold-diagnostics.spec.ts. This is about the chain itself: starting it from
// the track page, following it through a clean pass, a fail ending it, and
// what re-entering the walk afterwards actually resumes.
//
// js is the pilot's short track, in display order: closures -> this ->
// arrays -> promises -> coercion -> tdz -> js-checkpoint, with `this` gated
// on `closures` alone — exactly the shape that makes the walk's
// skip-and-reorder behaviour observable rather than a straight array walk.

test("walking the js track: pass, chain, a fail ends it, re-entry skips what passed", async ({
  page,
}) => {
  const thisConcept = conceptById("this");
  const closuresIntro = editorItemByKey("closures.intro");
  const thisIntro = editorItemByKey("this.intro");

  await page.goto("/javascript");
  await expect(page.getByTestId("test-track")).toBeVisible();
  await page.getByTestId("test-track").click();

  // straight to the cold challenge — no lesson chooser in between
  await expect(page.getByTestId("challenge-mode")).toHaveText("cold");
  await expect(page.getByRole("heading", { name: closuresIntro.title })).toBeVisible();
  // closures, arrays, coercion, tdz: the four unlocked-and-unstarted
  // concepts when the walk began — `this` (picked next) and `promises` are
  // still gated, and the checkpoint needs everything
  await expect(page.getByTestId("test-walk-progress")).toHaveText("testing out · 1 of 4");

  await replaceEditorCode(page, closuresIntro.solution);
  await runAndExpect(page, /\d+\/\d+ tests passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
  // the label names the walk's actual next pick, `this` — not `arrays`,
  // which sits earlier in the track's own file order but was locked until
  // this pass just now
  await expect(page.getByTestId("outcome-continue")).toContainText(
    `Test ${thisConcept.title}`,
  );

  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(thisConcept));
  await expect(page.getByTestId("challenge-mode")).toHaveText("cold");
  await expect(page.getByRole("heading", { name: thisIntro.title })).toBeVisible();
  await expect(page.getByTestId("test-walk-progress")).toHaveText("testing out · 2 of 4");

  // fail it outright: the stub as shipped, unedited, fails its own suite by
  // construction
  await runAndExpect(page, /\d+\/\d+ tests passing/);
  await expect(page.getByTestId("cold-miss")).toBeVisible();
  // the walk ended with the miss — no position left to show
  await expect(page.getByTestId("test-walk-progress")).toHaveCount(0);

  await page.getByTestId("open-refresher").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    thisConcept.lessonTitle,
  );

  // re-entering the walk skips `closures` (introduced) and resumes on
  // `this` — still not introduced, since the miss never wrote reps — rather
  // than restarting the chain from the top. The item itself is a different
  // one from the burned intro (the rotation's own job, not the walk's — see
  // cold-diagnostics.spec.ts), so the concept's own URL is what's checked.
  await page.goto("/javascript");
  await page.getByTestId("test-track").click();
  await expect(page).toHaveURL(conceptPath(thisConcept));
  await expect(page.getByTestId("challenge-mode")).toHaveText("cold");
  await expect(page.getByTestId("test-walk-progress")).toHaveText("testing out · 1 of 4");
});
