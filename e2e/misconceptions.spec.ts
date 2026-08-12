import { test, expect } from "@playwright/test";
import { conceptById } from "../src/content/concepts";
import { isEditorItem } from "../src/types";
import { runAndExpect, replaceEditorCode } from "./helpers";

// Misconception remediation on screen. The matcher is covered in
// src/engine/misconceptions.test.ts and the authored claims in
// src/content/misconceptions.test.ts; what this pins is that a real miss on a
// real runtime produces the named belief, hedged when the evidence is not
// decisive, and that a pass produces nothing.

const CONCEPT = "r-state-check";

const intro = () => {
  const c = conceptById(CONCEPT);
  if (!c || !isEditorItem(c.intro)) throw new Error(`${CONCEPT} has no editor intro`);
  return c.intro;
};

test("the untouched stub matches two beliefs at once, so it hedges", async ({ page }) => {
  await page.goto(`/react/${CONCEPT}`);
  await page.getByTestId("test-what-i-remember").click();
  await runAndExpect(page, /\d+\/\d+ tests passing/);

  const note = page.getByTestId("misconception-note");
  await expect(note).toBeVisible();
  await expect(note).toContainText("Possible issue");
  await expect(note).not.toContainText("This looks like");
});

test("fixing one of the two bugs narrows it to the other, confidently", async ({
  page,
}) => {
  const item = intro();
  // the storage half of the fix only: the ref survives, the queue still reads
  // a captured value
  const halfFixed = item.stub
    .replace(
      "let fired = 0; // rebuilt from scratch on every render",
      "const fired = React.useRef(0);",
    )
    .replace("fired += 1;", "fired.current += 1;")
    .replace(
      "const report = () => stats.report(fired);",
      "const report = () => stats.report(fired.current);",
    );

  await page.goto(`/react/${CONCEPT}`);
  await page.getByTestId("test-what-i-remember").click();
  await replaceEditorCode(page, halfFixed);
  await runAndExpect(page, /\d+\/\d+ tests passing/);

  const note = page.getByTestId("misconception-note");
  await expect(note).toContainText("This looks like");
  await expect(note).toContainText("reads the state the previous one produced");
});

test("a pass says nothing about beliefs at all", async ({ page }) => {
  const item = intro();
  await page.goto(`/react/${CONCEPT}`);
  await page.getByTestId("test-what-i-remember").click();
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /\d+\/\d+ tests passing/);

  await expect(page.getByTestId("misconception-note")).toHaveCount(0);
});
