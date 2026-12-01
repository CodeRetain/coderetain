import { test, expect, type Locator, type Page } from "@playwright/test";
import { TRACKS } from "../src/content/concepts";
import {
  chainedNext,
  conceptById,
  conceptPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedReviewDue,
  startDueReview,
  takeRefresher,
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

/** The element's box starts and ends inside the viewport, 320px unless told. */
async function expectFits(
  target: Locator,
  label: string,
  width: number = PHONE.width,
): Promise<void> {
  const box = await target.boundingBox();
  expect(box, `${label} should render`).not.toBeNull();
  expect(box!.x, `${label} starts inside the viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, `${label} ends inside the viewport`).toBeLessThanOrEqual(
    width + 1,
  );
}

/** Two boxes share no pixels: neither was laid out on top of the other. */
async function expectApart(a: Locator, b: Locator, label: string): Promise<void> {
  const [p, q] = [(await a.boundingBox())!, (await b.boundingBox())!];
  const apart =
    p.x + p.width <= q.x + 1 ||
    q.x + q.width <= p.x + 1 ||
    p.y + p.height <= q.y + 1 ||
    q.y + q.height <= p.y + 1;
  expect(apart, `${label} must not overlap`).toBe(true);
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

  // Every lesson in the topic index is a title plus its track label. As a
  // nowrap pair the longest ones are wider than this row, and the tail went
  // past the edge.
  test("topic index titles wrap instead of running past the edge", async ({ page }) => {
    await page.goto("/topics");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Topics");
    const pastEdge = await page
      .locator("#main a")
      .evaluateAll(
        (links, vw) =>
          links
            .filter((a) => a.getBoundingClientRect().right > vw + 1)
            .map((a) => a.textContent),
        PHONE.width,
      );
    expect(pastEdge, "topic links laid out past the right edge").toEqual([]);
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

// 320 is the floor, and for a while it was the only width anything here ran
// at. The header's wrap rule was a `max-width: 359px` query written to pass
// it, so every phone anyone actually owns — 360 through 430 — got the
// unwrapped desktop row in a third of the space: the count pill laid over the
// wordmark and the last three controls past the right edge, clipped by the
// shell. A floor proves the floor. These are the widths in between.
for (const width of [360, 390, 430]) {
  test.describe(`a ${width}px phone`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("the header keeps every control on screen and off the wordmark", async ({
      page,
    }) => {
      await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });
      await page.goto("/");

      const header = page.getByTestId("app-header");
      await expect(header).toBeVisible();
      await expectNoInnerOverflow(header, "app-header");

      const wordmark = header.getByText("CodeRetain", { exact: true });
      const pill = page.getByRole("button", { name: "Reviews due · 1" });
      const controls: [Locator, string][] = [
        [pill, "reviews-due pill"],
        [header.getByRole("link", { name: "Topics" }), "topics link"],
        [page.getByRole("button", { name: /Skill map/ }), "skill map button"],
        [page.getByTestId("theme-toggle"), "theme toggle"],
        [page.getByRole("button", { name: "Keyboard shortcuts" }), "help button"],
      ];
      for (const [control, label] of controls) {
        await expectFits(control, label, width);
        await expectApart(wordmark, control, `wordmark and ${label}`);
      }
      // two rows, not three: the compact layout, rather than the action
      // block wrapping whole and then wrapping again inside itself
      expect((await header.boundingBox())!.height).toBeLessThan(100);
    });

    test("a cold attempt's top bar keeps the way out on screen", async ({ page }) => {
      await page.goto(conceptPath(conceptById("closures")));
      await page.getByTestId("test-what-i-remember").click();

      const bar = page.getByTestId("challenge-bar");
      await expect(bar).toBeVisible();
      await expectNoInnerOverflow(bar, "challenge-bar");
      // last on the row, so the first thing a row that does not wrap loses
      await expectFits(page.getByTestId("open-refresher"), "open-refresher", width);
      await expectFits(page.getByTestId("challenge-mode"), "challenge mode", width);
    });

    test("lesson callouts and track headings wrap their titles", async ({ page }) => {
      const concept = conceptById("closures");
      await page.goto(conceptPath(concept));
      await takeRefresher(page);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        concept.lessonTitle,
      );
      // buttons are nowrap by default, and a callout's heading is a button
      const callouts = page.locator("#main button[aria-expanded]");
      expect(await callouts.count()).toBeGreaterThan(0);
      for (const callout of await callouts.all()) {
        await expectNoInnerOverflow(callout, "callout heading");
        await expectFits(callout, "callout heading", width);
      }

      // the checkpoint section: the track's longest card title, under a
      // heading whose counts share its row
      const section = TRACKS.find((t) => t.id === "js")!.sections.find((sec) =>
        sec.conceptIds.includes("js-checkpoint"),
      )!;
      await page.goto("/javascript");
      const title = page.getByRole("button", {
        name: conceptById("js-checkpoint").title,
        exact: true,
      });
      await expectFits(title, "concept card title", width);
      // the goal keeps a readable measure instead of being squeezed into a
      // strip beside its own counts
      const goal = page.getByText(section.goal, { exact: true });
      expect((await goal.boundingBox())!.width).toBeGreaterThan(width / 2);
      await expectFits(
        page.getByText(/^0\/1 introduced · 0\/1 durable$/),
        "section counts",
        width,
      );
    });
  });
}

// The code under test is the exercise. In the stacked layout the work column
// was a flat 320px, and its toolbar and results dock are fixed heights that
// fill it: at 360x780 the editor came out 37px, and on any phone taller than
// 800px, where the dock takes its full height, 0px. The challenge showed a
// Run button and no code. Nothing failed, because the editor is still in the
// DOM and still takes keystrokes; the 320x700 loop above types into a pane
// two lines tall and passes. So these measure the pane.
for (const [width, height] of [
  [360, 780],
  [390, 844],
  [430, 932],
] as const) {
  test.describe(`a ${width}x${height} phone's challenge`, () => {
    test.use({ viewport: { width, height } });

    test("an editor item shows its code, with the run button and the dock", async ({
      page,
    }) => {
      await page.goto(conceptPath(conceptById("closures")));
      await page.getByTestId("test-what-i-remember").click();
      await expect(page.locator(".cm-content")).toBeVisible();

      const run = page.getByTestId("run-tests");
      await run.scrollIntoViewIfNeeded();
      const geometry = await page.evaluate(() => {
        const pane = document.querySelector(".cm-scroller")!.getBoundingClientRect();
        const dock = document.querySelector(".crResultsDock")!.getBoundingClientRect();
        const lines = [...document.querySelectorAll(".cm-line")].filter((line) => {
          const r = line.getBoundingClientRect();
          return r.top >= pane.top - 1 && r.bottom <= pane.bottom + 1;
        }).length;
        return { paneHeight: pane.height, lines, paneBottom: pane.bottom, dock };
      });
      // the closures stub is nine lines; all of it, not a slit
      expect(geometry.lines).toBeGreaterThanOrEqual(9);
      expect(geometry.paneHeight).toBeGreaterThanOrEqual(200);
      // and the pane sits above the dock rather than under it
      expect(geometry.paneBottom).toBeLessThanOrEqual(geometry.dock.top + 1);

      // toolbar, code and dock fit the screen together: run, then read the
      // result, without scrolling between the two
      await runAndExpect(page, /\d+\/\d+ tests passing/);
      await expect(run).toBeInViewport();
      await expect(page.getByTestId("results-head")).toBeInViewport();
    });

    test("a predict item shows its source above the prediction box", async ({ page }) => {
      await seedReviewDue(page, "closures", { vNext: 0, stability: 4 });
      await startDueReview(page);

      const box = page.getByRole("textbox", { name: "Your predicted console output" });
      await box.scrollIntoViewIfNeeded();
      const geometry = await page.evaluate(() => {
        const shell = document.querySelector('[class*="paneShell"]')!;
        const pane = shell.getBoundingClientRect();
        const lines = [...shell.querySelectorAll('[class*="codeRow"]')].filter((row) => {
          const r = row.getBoundingClientRect();
          return r.top >= pane.top - 1 && r.bottom <= pane.bottom + 1;
        }).length;
        const ta = document
          .querySelector('textarea[aria-label="Your predicted console output"]')!
          .getBoundingClientRect();
        return { lines, paneBottom: pane.bottom, textareaTop: ta.top };
      });
      // the same floor the short desktop window is held to in predict.spec.ts
      expect(geometry.lines).toBeGreaterThanOrEqual(4);
      expect(geometry.paneBottom).toBeLessThanOrEqual(geometry.textareaTop + 1);
    });
  });
}

// Between the phone layout and the full row there is a band where the full
// header is too wide. It used to absorb that by shrinking the home link under
// its own text, which the header's scrollWidth never registers: the tagline
// spilled out of the link and under the count pill. So the assertion that
// bites at 600 is on the link. 768 fitted before and is here to keep fitting.
for (const width of [600, 768]) {
  test(`the header neither clips nor overlaps at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await seedReviewDue(page, "closures", { vNext: 1, stability: 4 });
    await page.goto("/");

    const header = page.getByTestId("app-header");
    await expect(header).toBeVisible();
    await expectNoInnerOverflow(header, "app-header");
    const home = header.getByRole("link", { name: "CodeRetain home" });
    await expectNoInnerOverflow(home, "home link");
    const pill = page.getByRole("button", { name: "Reviews due · 1" });
    await expectApart(home, pill, "home link and reviews-due pill");
    await expectFits(
      page.getByRole("button", { name: "Keyboard shortcuts" }),
      "help button",
      width,
    );
  });
}
