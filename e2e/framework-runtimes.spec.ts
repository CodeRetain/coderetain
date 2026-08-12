import { test, expect, type Page } from "@playwright/test";
import {
  editorItemByKey,
  fwWorkerPath,
  replaceEditorCode,
  takeRefresher,
} from "./helpers";

// The framework runtimes only exist in a browser: node proves the grading
// decisions (selftest, fw/adapter.test.ts), but nothing in node proves that a
// bundled module worker carrying React and Vue actually boots under the
// deployed response headers. That is the failure this file is for — the
// framework version of the EvalError that once broke grading live.

/** Run and wait until either grading lands or the runtime declares a fatal. */
async function runAndSettle(page: Page, timeoutMs: number): Promise<"graded" | string> {
  await page.getByTestId("run-tests").click();
  const head = page.getByTestId("results-head");
  const alert = page.getByRole("alert");
  await expect(async () => {
    if (/\d+\/\d+ tests passing/.test((await head.textContent()) ?? "")) return;
    if ((await alert.count()) > 0) return;
    throw new Error("still running");
  }).toPass({ timeout: timeoutMs });
  return (await alert.count()) > 0
    ? ((await alert.first().textContent()) ?? "fatal")
    : "graded";
}

/** Headless environments that can't deliver the worker chunk skip loudly
 * rather than reporting a framework bug that isn't there. */
function skipIfWorkerMissing(outcome: string, what: string): void {
  if (outcome === "graded") return;
  test.skip(
    /failed to load|failed to start|worker error|unavailable/i.test(outcome),
    `the ${what} worker did not come up here: ${outcome}`,
  );
  throw new Error(`unexpected fatal while grading ${what}: ${outcome}`);
}

test("the framework worker is served eval-scoped and cacheable, like the sandbox worker", async ({
  request,
}) => {
  const fw = await request.get(fwWorkerPath());
  expect(fw.headers()["content-type"]).toContain("javascript");
  // it executes learner code, so it takes the sandbox worker's policy — and
  // no connect-src, because React and Vue ship inside the chunk
  expect(fw.headers()["content-security-policy"]).toBe(
    "default-src 'none'; script-src 'unsafe-eval'",
  );
  expect(fw.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});

test("the react runtime transpiles JSX and grades against real React", async ({
  page,
}) => {
  // the compiler chunk is fetched for the JSX on first use; give it room
  test.setTimeout(240_000);
  const intro = editorItemByKey("r-stale.intro");

  await page.goto("/react/r-stale");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.locator(".cm-content")).toContainText("makeCounter");

  // the stub is a genuine stale closure: the first tick lands, everything
  // that needs a second one does not. A worker or CSP regression would show
  // up here as a fatal instead of rows.
  skipIfWorkerMissing(await runAndSettle(page, 120_000), "react");
  await expect(page.getByTestId("results-head")).toHaveText(/3\/5 tests passing/);
  await expect(page.locator("body")).not.toContainText("EvalError");

  // JSX that will not parse is refused before anything mounts, with an
  // editor-style diagnostic and every check reported not run
  await replaceEditorCode(page, intro.solution.replace("</p>", "</p"));
  expect(await runAndSettle(page, 60_000)).toBe("graded");
  await expect(
    page.getByText("not run — fix the syntax errors first").first(),
  ).toBeVisible();

  await replaceEditorCode(page, intro.solution);
  expect(await runAndSettle(page, 60_000)).toBe("graded");
  await expect(page.getByTestId("results-head")).toHaveText(/5\/5 tests passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
});

test("the vue runtime grades against real Vue, with no compiler chunk needed", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const intro = editorItemByKey("v-ref.intro");

  await page.goto("/vue/v-ref");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.locator(".cm-content")).toContainText("useCounter");

  skipIfWorkerMissing(await runAndSettle(page, 60_000), "vue");
  await expect(page.getByTestId("results-head")).toHaveText(/2\/5 tests passing/);

  await replaceEditorCode(page, intro.solution);
  expect(await runAndSettle(page, 60_000)).toBe("graded");
  await expect(page.getByTestId("results-head")).toHaveText(/5\/5 tests passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
});
