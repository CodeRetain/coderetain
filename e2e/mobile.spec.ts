import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  chainedNext,
  conceptById,
  conceptPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  startDueReview,
} from "./helpers";

// 320px is the narrow-phone floor. Two passes live here and they check
// different things.
//
// The first drives the review at desktop width and then squeezes the viewport
// to 320 with the bars mounted — the same relayout a rotating phone performs.
// The second boots at 320 and never leaves it, which is the only way to catch
// anything that depends on the first paint rather than a reflow.
//
// One thing to know before adding assertions here: the app shell is
// `overflow:hidden` and #main is `overflow-x:hidden`, so
// documentElement.scrollWidth can never exceed the viewport no matter how
// badly a row overflows. Document-level overflow checks are therefore nearly
// vacuous; the assertions that bite are per-element — an element's own
// scrollWidth against its clientWidth, and its box against the viewport edge.

const PHONE = { width: 320, height: 700 } as const;

/** The element's box starts and ends inside the 320px viewport. */
async function expectFits(target: Locator, label: string): Promise<void> {
  const box = await target.boundingBox();
  expect(box, `${label} should render`).not.toBeNull();
  expect(box!.x, `${label} starts inside the viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${label} ends inside the viewport`).toBeLessThanOrEqual(
    321,
  );
}

/** The element hides nothing beyond its own edge. */
async function expectNoInnerOverflow(target: Locator, label: string): Promise<void> {
  expect(
    await target.evaluate((el) => el.scrollWidth - el.clientWidth),
    `${label} must not clip its own content`,
  ).toBeLessThanOrEqual(0);
}

async function expectBarsFitAt320(page: Page): Promise<void> {
  const rateBar = page.getByTestId("rate-bar");
  await expect(rateBar).toBeVisible();
  await expectNoInnerOverflow(rateBar, "rate-bar");
  await expectFits(page.getByTestId("rate-hard"), "rate-hard");
  await expectFits(page.getByTestId("rate-easy"), "rate-easy");
  await expectFits(page.getByTestId("rate-note"), "rate-note");
  // it wrapped: the explainer sits on a lower row than the leading label
  const label = await page.getByText("All green. Rate the recall:").boundingBox();
  const note = await page.getByTestId("rate-note").boundingBox();
  expect(note!.y).toBeGreaterThan(label!.y);
}

test("rating and outcome bars wrap at 320px without horizontal overflow", async ({
  page,
}) => {
  const item = editorItemByKey("closures.v2");
  await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });
  await startDueReview(page);

  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /4\/4 tests passing/);
  await expect(page.getByTestId("rate-bar")).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  await expectBarsFitAt320(page);
  // and the document itself gained no sideways scroll
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.getByTestId("rate-hard").click();
  const outcomeBar = page.getByTestId("outcome-bar");
  await expect(outcomeBar).toBeVisible();
  await expectNoInnerOverflow(outcomeBar, "outcome-bar");
  await expectFits(page.getByTestId("outcome-detail"), "outcome-detail");
  await expectFits(page.getByTestId("outcome-continue"), "outcome-continue");
});

test.describe("a phone that never sees a wider viewport", () => {
  test.use({ viewport: PHONE });

  // The two rows that were still clipping after the editor toolbar was fixed.
  // Both live inside `overflow:hidden` shells, so the failure was silent: the
  // tail of the row — the help button, the end of the queue count — was laid
  // out past the viewport edge and nothing scrolled to it. expectFits catches
  // that where a document-level scrollWidth check can't.
  test("the header and the challenge top bar wrap instead of losing their tail", async ({
    page,
  }) => {
    await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });
    await page.goto("/");

    const header = page.getByTestId("app-header");
    await expect(header).toBeVisible();
    await expectNoInnerOverflow(header, "app-header");
    const help = page.getByRole("button", { name: "Keyboard shortcuts" });
    // the help button is last on the row and so the first thing lost
    await expectFits(help, "help button");
    await expectFits(
      page.getByRole("button", { name: "Reviews due · 1" }),
      "reviews-due pill",
    );
    await expectFits(page.getByRole("button", { name: /Skill map/ }), "skill map button");
    // it wrapped rather than merely shrank: the actions sit below the wordmark
    const wordmark = (await header
      .getByText("CodeRetain", { exact: true })
      .boundingBox())!;
    expect((await help.boundingBox())!.y).toBeGreaterThan(wordmark.y);

    await page.getByTestId("start-reviews").click();
    await expect(page.getByTestId("challenge-mode")).toHaveText("review");

    const bar = page.getByTestId("challenge-bar");
    await expect(bar).toBeVisible();
    await expectNoInnerOverflow(bar, "challenge-bar");
    await expectFits(page.getByTestId("challenge-mode"), "challenge mode chip");
    // the queue count is the tail of this one
    await expectFits(page.getByText("queue: 1 due"), "queue count");
  });

  test("the whole review loop works at 320px: home, lesson, editor, run, dock, rating", async ({
    page,
  }) => {
    const concept = conceptById("closures");
    const item = editorItemByKey("closures.v2");
    await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });

    // ---- home
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Reviews due · 1" })).toBeVisible();
    const banner = page.locator("#main").getByTestId("start-reviews");
    await expectFits(banner, "due banner start-reviews");

    // ---- lesson, reached by tapping the card rather than deep-linking in
    await page.getByRole("button", { name: concept.title, exact: true }).click();
    await expect(page).toHaveURL("/javascript/closures");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveText(concept.lessonTitle);
    await expectFits(h1, "lesson heading");
    await expectFits(page.getByTestId("start-challenge"), "start-challenge");
    // display snippets are wider than the phone by nature: they must scroll
    // inside their own box instead of stretching the column
    for (const pre of await page.locator("#main pre").all()) {
      await expectFits(pre, "lesson code block");
    }

    // ---- navigation back out, then into the due review
    //
    // The lesson's back control resolves to wherever the learner came from,
    // and this one tapped a card on home, so it points there.
    const back = page.getByRole("link", { name: "← back to all concepts" });
    await expectFits(back, "lesson back link");
    await back.click();
    await expect(page).toHaveURL("/");
    await page.getByTestId("start-reviews").click();
    await expect(page.getByTestId("challenge-mode")).toHaveText("review");
    await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
    await expectFits(page.getByRole("button", { name: "← esc" }), "esc");

    // the two columns stack: the brief sits entirely above the editor
    const briefBox = (await page.locator(".crChallengeBrief").boundingBox())!;
    const editorBox = (await page.locator(".cm-editor").boundingBox())!;
    expect(editorBox.y).toBeGreaterThanOrEqual(briefBox.y + briefBox.height - 1);

    // ---- run the stub as it ships
    //
    // The editor toolbar wraps rather than clipping: the pane's overflow is
    // hidden, so a row that overflows loses its tail instead of scrolling to
    // it. Assert the whole Run button is on screen, not merely tappable.
    await expectFits(page.getByTestId("run-tests"), "run-tests");

    await runAndExpect(page, /1\/4 tests passing/);
    await expectFits(page.getByTestId("results-head"), "results-head");
    await expect(page.locator("[data-result='fail']").first()).toBeVisible();

    // ---- fix it in the real buffer and pass
    //
    // focusOnly, not a click: .cm-content is taller and wider than the pane
    // that clips it, so its centre point sits under the give-up button or a
    // results row and Playwright's click is intercepted on all three engines.
    // Focus is where a real tap ends up anyway; every keystroke after it is
    // identical, so the run below is still graded from the editor's buffer.
    await replaceEditorCode(page, item.solution, { focusOnly: true });
    await runAndExpect(page, /4\/4 tests passing/);

    // ---- the bars, laid out at 320 from the start rather than resized into it
    await expectBarsFitAt320(page);
    await page.getByTestId("rate-hard").click();

    const outcomeBar = page.getByTestId("outcome-bar");
    await expect(outcomeBar).toBeVisible();
    await expectNoInnerOverflow(outcomeBar, "outcome-bar");
    await expect(page.getByTestId("outcome-title")).toHaveText("Relearned.");
    await expectFits(page.getByTestId("outcome-detail"), "outcome-detail");
    await expectFits(page.getByTestId("outcome-continue"), "outcome-continue");

    // ---- and on into the new concept the drained queue chains to, whose
    // label is the longest string this button ever carries
    await expectFits(page.getByTestId("outcome-continue"), "outcome-continue");
    await page.getByTestId("outcome-continue").click();
    await expect(page).toHaveURL(conceptPath(chainedNext(["closures"])));
  });
});
