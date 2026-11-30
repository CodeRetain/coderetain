import { test, expect } from "@playwright/test";
import { CONCEPTS } from "../src/content/concepts";
import { conceptPath, runAndExpect, takeRefresher } from "./helpers";

// Authors mark code with backticks wherever they name it. Prose that goes
// through the content parser turns those spans into code; a string that
// skipped the parser used to be printed as written, backticks and all. The
// unit guard in src/content/meta.test.ts keeps markup out of the fields that
// are printed verbatim on purpose. These pin the two that are prose and so
// render it instead: a callout's heading, and a misconception's correction.

/** The first concept whose lesson has a callout heading naming code. */
const calloutWithCode = () => {
  for (const c of CONCEPTS) {
    for (const b of c.lessonBody) {
      if (b.kind === "callout" && b.title.includes("`")) return { concept: c, block: b };
    }
  }
  throw new Error("no callout heading carries a code span any more");
};

test("a callout heading renders its code span as code", async ({ page }) => {
  const { concept, block } = calloutWithCode();
  const [, code] = block.title.split("`");

  await page.goto(conceptPath(concept));
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(concept.lessonTitle);

  const heading = page
    .locator("#main button[aria-expanded]")
    .filter({ hasText: block.title.replaceAll("`", "") });
  await expect(heading).toHaveCount(1);
  await expect(heading).not.toContainText("`");
  await expect(heading.locator("code")).toHaveText(code);
});

test("a misconception's correction renders its code span as code", async ({ page }) => {
  // r-state-check's untouched stub fails the two tests that name the belief
  // whose correction quotes the stub's own declaration
  await page.goto("/react/r-state-check");
  await page.getByTestId("test-what-i-remember").click();
  await runAndExpect(page, /\d+\/\d+ tests passing/);

  const note = page.getByTestId("misconception-note");
  await expect(note).toBeVisible();
  await expect(note).not.toContainText("`");
});
