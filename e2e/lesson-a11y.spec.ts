import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test, expect, type Page } from "@playwright/test";
import { conceptById, conceptPath, takeRefresher } from "./helpers";

// axe over rendered lesson pages. contrast.test.ts proves the palette is AA,
// but it can't see which token a component picks: the deep-dive label once
// used the border token, which is only held to 3:1, and passed every unit
// test. Nor can a unit test see whether a code box overflows at a given
// width and so needs to be focusable to be scrolled from the keyboard.
//
// These four lessons carry every lesson block between them: plain, reveal and
// run snippets, pitfalls, deep dives with code, and the example runner. Each
// is checked open, deep dives expanded, in both themes, at a desktop width
// and a phone width, since a snippet that fits at 1000px can overflow at 375.
//
// The app's CSP refuses injected scripts, axe included. This spec bypasses it
// for its own pages; sandbox-csp.spec.ts is the one that holds the CSP.
test.use({ bypassCSP: true });

const AXE = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"];
const LESSONS = ["closures", "r-batch", "r-cleanup", "v-ref", "t-narrow"];
const WIDTHS = [1000, 375];
const APPEARANCE_KEY = "coderetain-appearance";

interface Finding {
  rule: string;
  targets: string[];
}

async function axeFindings(page: Page): Promise<Finding[]> {
  await page.evaluate(AXE);
  return page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
    const { violations } = await axe.run(document, {
      runOnly: { type: "tag", values: tags },
    });
    return violations.map((v) => ({
      rule: v.id,
      targets: v.nodes.map((n) => n.target.join(" ")),
    }));
  }, TAGS);
}

async function openEveryDeepDive(page: Page): Promise<void> {
  const closed = page.locator('#main button[aria-expanded="false"]', {
    hasText: "deep dive",
  });
  while ((await closed.count()) > 0) await closed.first().click();
}

/** Partway into each visual, so its later parts are on the page too. */
async function openVisuals(page: Page): Promise<void> {
  for (const trace of await page.getByTestId("trace").all()) {
    for (let i = 0; i < 4; i++) await trace.getByRole("button", { name: "Next" }).click();
  }
  for (const scene of await page.getByTestId("scene").all())
    for (let i = 0; i < 4; i++) await scene.getByRole("button", { name: "Next" }).click();
  for (const queue of await page.getByTestId("queue").all()) {
    await queue.getByRole("textbox").fill("0");
    await queue.getByRole("button", { name: "Walk queue" }).click();
  }
}

for (const id of LESSONS) {
  for (const theme of ["light", "dark"] as const) {
    test(`lesson ${id}, ${theme} theme: no axe violations at desktop or phone width`, async ({
      page,
    }) => {
      const concept = conceptById(id);
      await page.addInitScript(
        ([key, t]) => localStorage.setItem(key, JSON.stringify({ theme: t })),
        [APPEARANCE_KEY, theme],
      );
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(conceptPath(concept));
        await takeRefresher(page);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          concept.lessonTitle,
        );
        expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(
          theme,
        );
        await openEveryDeepDive(page);
        expect(await axeFindings(page), `at ${width}px`).toEqual([]);
        if ((await page.getByTestId("scene").count()) === 0) continue;
        await openVisuals(page);
        expect(await axeFindings(page), `visuals open, at ${width}px`).toEqual([]);
      }
    });
  }
}
