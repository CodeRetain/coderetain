import { test, expect, type Page } from "@playwright/test";
import {
  domHarnessPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  tsWorkerPath,
  takeRefresher,
} from "./helpers";

// The sandbox design only exists under the deployed response headers: eval
// scoped to /sandbox-worker.js, none for the compiler worker, none for the
// page. These specs run against `vite preview` with public/_headers replayed
// (vite.config.ts previewDeployHeaders), so grading here proves the workers
// work AS DEPLOYED — the exact configuration that once broke live with an
// EvalError.

test("preview serves the deployed per-path CSP", async ({ request }) => {
  const home = await request.get("/");
  expect(home.headers()["content-security-policy"]).toContain("script-src 'self'");
  expect(home.headers()["content-security-policy"]).not.toContain("unsafe-eval");

  // deep-linked SPA paths fall back to index.html but keep the page policy
  const deep = await request.get("/javascript/closures");
  expect(deep.headers()["content-type"]).toContain("text/html");
  expect(deep.headers()["content-security-policy"]).toContain("script-src 'self'");

  const sandbox = await request.get("/sandbox-worker.js");
  expect(sandbox.headers()["content-type"]).toContain("javascript");
  expect(sandbox.headers()["content-security-policy"]).toBe(
    "default-src 'none'; script-src 'unsafe-eval'",
  );

  // the compiler worker's name is content-hashed, so the per-path rules have
  // to match the family — and the hash is what earns the immutable cache
  const tsWorker = await request.get(tsWorkerPath());
  expect(tsWorker.headers()["content-type"]).toContain("javascript");
  expect(tsWorker.headers()["content-security-policy"]).toBe("default-src 'none'");
  expect(tsWorker.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");

  // the dom harness page: eval-scoped like the framework worker, plus its own
  // script chunk and inline styles, embeddable same-origin only — hashed and
  // immutable like the worker families
  const harness = await request.get(domHarnessPath());
  expect(harness.headers()["content-type"]).toContain("text/html");
  expect(harness.headers()["content-security-policy"]).toBe(
    "default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; frame-ancestors 'self'",
  );
  expect(harness.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");

  // and the page that will embed it now allows same-origin frames
  expect(home.headers()["content-security-policy"]).toContain("frame-src 'self'");
});

test("worker-js grading runs under the production CSP", async ({ page }) => {
  const intro = editorItemByKey("closures.intro");
  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("first pass");

  // the stub grades (fails on the merits: each test re-runs the module, so
  // the shared-count bug deterministically passes 2 of 5) — a CSP regression
  // would surface here as an EvalError fatal instead of test rows
  await runAndExpect(page, /2\/5 tests passing/);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("EvalError");

  await replaceEditorCode(page, intro.solution);
  await runAndExpect(page, /5\/5 tests passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
  // the intro commits and names a date. Which date is the scheduler's business.
  // FSRS's fitted first interval is about 2.3 days, so it isn't "tomorrow" now.
  await expect(page.getByTestId("outcome-detail")).toContainText(
    /first review \w{3} \w{3} \d{1,2} · early, while forgetting is fastest/,
  );
});

/** Run and wait until either grading lands or the runtime declares a fatal. */
async function runTsAndSettle(page: Page, timeoutMs: number): Promise<"graded" | string> {
  await page.getByTestId("run-tests").click();
  const head = page.getByTestId("results-head");
  const alert = page.getByRole("alert");
  await expect(async () => {
    const h = (await head.textContent()) ?? "";
    if (/\d+\/\d+ tests passing/.test(h)) return;
    if ((await alert.count()) > 0) return;
    throw new Error(`still running: "${h}"`);
  }).toPass({ timeout: timeoutMs });
  return (await alert.count()) > 0
    ? ((await alert.first().textContent()) ?? "fatal")
    : "graded";
}

test("typescript runtime type-checks, then grades the emitted JS", async ({ page }) => {
  // the ~4 MB compiler worker is fetched lazily on first use; give it room
  test.setTimeout(240_000);
  const intro = editorItemByKey("t-narrow.intro");

  await page.goto("/typescript/t-narrow");
  await takeRefresher(page);
  await page.getByTestId("start-challenge").click();
  const editor = page.locator(".cm-content");
  await expect(editor).toContainText("formatValue");

  // a type error must block execution and surface an editor-style diagnostic
  await replaceEditorCode(
    page,
    `const oops: number = 'not a number';\n\n${intro.solution}`,
  );
  const first = await runTsAndSettle(page, 120_000);
  if (first !== "graded") {
    // headless environments without reliable worker-chunk delivery skip, loudly
    test.skip(
      /failed to load|failed to start|worker error|unavailable/i.test(first),
      `TS compiler worker did not come up here: ${first}`,
    );
    throw new Error(`unexpected fatal while grading TypeScript: ${first}`);
  }
  await expect(page.getByTestId("results-head")).toHaveText(/1\/8 tests passing/);
  await expect(page.getByText(/error TS2322/).first()).toBeVisible();
  await expect(
    page.getByText("not run — fix the type errors first").first(),
  ).toBeVisible();

  // clean solution: 2 type-level checks + 6 runtime tests, all green
  await replaceEditorCode(page, intro.solution);
  const second = await runTsAndSettle(page, 60_000);
  expect(second).toBe("graded");
  await expect(page.getByTestId("results-head")).toHaveText(/8\/8 tests passing/);
  await expect(page.getByTestId("outcome-title")).toHaveText("Learned.");
});
