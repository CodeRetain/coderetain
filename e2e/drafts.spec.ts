import { test, expect } from "@playwright/test";
import { editorItemByKey, replaceEditorCode, takeRefresher } from "./helpers";

// Draft saving is debounced (~1s after the last keystroke); pagehide and
// tab-hidden flush whatever is pending so a closing tab can't lose typing.
// This drives that exact path: type, fire pagehide inside the debounce
// window, reload, and expect the draft back in the editor.

test("a typed draft survives pagehide-flush and reload", async ({ page }) => {
  const stub = editorItemByKey("closures.intro").stub;
  const marker = "// e2e draft marker 4213";

  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  const editor = page.locator(".cm-content");
  await expect(editor).toContainText("shared by every counter");

  // replace the buffer, then flush the debounced save the way a closing tab
  // does — no waiting out the timer first
  await replaceEditorCode(page, `${marker}\n${stub}`);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));

  await page.reload();
  // a browse challenge shares its concept's URL, so the reload lands on the
  // lesson; re-entering the challenge must serve the draft, not the stub
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(editor).toContainText(marker);
});
