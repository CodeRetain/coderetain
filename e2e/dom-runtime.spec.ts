import { test, expect } from "@playwright/test";
// import the transpile half directly: grade.ts pulls the bundled lib files
// through import.meta.glob, which the Playwright runner does not provide
import { LOOP_GUARD_MESSAGE, transpileTsx } from "../src/sandbox/ts/transpile";
import { domHarnessPath, runInDomHarness } from "./helpers";

// The dom runtime only exists in a browser: node proves the host decisions
// (dom/adapter.test.ts, dom/loop-guard.test.ts), but nothing in node proves
// that a page carrying a real layout engine boots under the deployed response
// headers, resolves real computed styles, and dies on schedule when a sync
// loop spins — the dom version of the EvalError that once broke grading live.
//
// The specs drive the harness page directly (top-level navigation plus
// postMessage, see runInDomHarness) with code transpiled through the same
// guarded pipeline the adapter composes. No dom-runtime content exists yet,
// so there is no in-app route to a dom run; the first Phase C concept brings
// one, and e2e/dom-calibration.spec.ts takes over as the content's truth.

/** The production transpile step, loop guard on, syntax errors loud. */
function guarded(source: string): string {
  const reply = transpileTsx(source, "main.js", true);
  if (reply.fatal || reply.code === null)
    throw new Error(reply.fatal ?? reply.diagnostics.map((d) => d.formatted).join("\n"));
  return reply.code;
}

test("the harness page is served with its own CSP and cached immutably", async ({
  request,
}) => {
  const res = await request.get(domHarnessPath());
  expect(res.headers()["content-type"]).toContain("text/html");
  // learner code executes here, so it takes the framework worker's eval
  // allowance, plus its own script chunk and the styles css() injects — and
  // no connect-src, so challenge code has no network in this document either
  expect(res.headers()["content-security-policy"]).toBe(
    "default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; frame-ancestors 'self'",
  );
  expect(res.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});

test("a graded run resolves real layout, real names and roles, and real axe verdicts", async ({
  page,
}) => {
  await page.goto(domHarnessPath());
  const result = await runInDomHarness(page, {
    mode: "exec",
    code: guarded(
      [
        "css('.box { width: 250px; height: 40px; display: block; }');",
        'root.innerHTML = \'<div class="box"></div><button aria-label="Save"></button><button id="bad"></button>\';',
        "await tick();",
        "console.log(getComputedStyle(root.firstElementChild).width);",
        "console.log(roleOf(root.children[1]), nameOf(root.children[1]));",
        "const v = await axe(root, ['button-name']);",
        "console.log(v.length, v[0] && v[0].id);",
      ].join("\n"),
    ),
    tests: [],
  });
  expect(result.error).toBeUndefined();
  // a worker could never say "250px": that number is the layout engine's
  expect(result.logs).toEqual(["250px", "button Save", "1 button-name"]);
});

test("tests mode grades through the shared harness with real assertion rows", async ({
  page,
}) => {
  await page.goto(domHarnessPath());
  const result = await runInDomHarness(page, {
    mode: "tests",
    code: guarded("root.innerHTML = '<p>one</p>';"),
    tests: [
      {
        name: "renders the paragraph",
        code: guarded("assertEqual(root.textContent, 'one');"),
      },
      {
        name: "a wrong expectation fails with expected/actual",
        code: guarded("assertEqual(root.textContent, 'two');"),
      },
    ],
  });
  expect(result.results).toHaveLength(2);
  expect(result.results![0].pass).toBe(true);
  expect(result.results![1].pass).toBe(false);
  expect(result.results![1].expected).toBe("'two'");
  expect(result.results![1].actual).toBe("'one'");
});

test("a synchronous loop is terminated by the injected deadline, and the page survives", async ({
  page,
}) => {
  // the guard fires at the 4s budget; give the whole exchange room
  test.setTimeout(120_000);
  await page.goto(domHarnessPath());
  const result = await runInDomHarness(page, {
    mode: "exec",
    code: guarded("while (true) {}"),
    tests: [],
  });
  expect(result.ok).toBe(false);
  expect(result.error).toContain(LOOP_GUARD_MESSAGE);
  // the loop ran on the page's own thread and still ended: the page answers
  expect(await page.evaluate(() => 6 * 7)).toBe(42);
  // and the next run starts from a clean document
  const after = await runInDomHarness(page, {
    mode: "exec",
    code: guarded(
      "console.log(document.querySelectorAll('style').length, root.childElementCount);",
    ),
    tests: [],
  });
  expect(after.logs).toEqual(["0 0"]);
});

test("the harness ignores messages that are not same-origin parent runs", async ({
  page,
}) => {
  await page.goto(domHarnessPath());
  // a message of the wrong shape draws no reply; a real one after it still runs
  const result = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let replies = 0;
        window.addEventListener("message", (e) => {
          const d = e.data as { type?: unknown; result?: unknown };
          if (d && d.type === "cr-dom-result") {
            replies += 1;
            resolve({ replies, result: d.result });
          }
        });
        window.postMessage({ type: "not-a-run", payload: {} }, location.origin);
        window.postMessage(
          {
            type: "cr-dom-run",
            payload: { mode: "exec", code: "console.log('ran');", tests: [] },
          },
          location.origin,
        );
      }),
  );
  expect(result).toEqual({ replies: 1, result: { ok: true, logs: ["ran"] } });
});
