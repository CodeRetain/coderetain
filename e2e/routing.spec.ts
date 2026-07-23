import { test, expect } from "@playwright/test";
import { conceptById } from "./helpers";

// Deep links are load-bearing: the URL decides the first view, a refresh must
// restore it, and the SPA fallback must still say "no page here" for paths
// that resolve to nothing.

test("concept deep link renders the lesson and survives a refresh", async ({ page }) => {
  const c = conceptById("closures");
  await page.goto("/javascript/closures");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page).toHaveTitle(`${c.title} · CodeRetain`);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page).toHaveURL("/javascript/closures");
});

test("track-id alias is accepted and canonicalised in place", async ({ page }) => {
  const c = conceptById("closures");
  await page.goto("/js/closures");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page).toHaveURL("/javascript/closures");
});

test("unknown paths render the not-found view", async ({ page }) => {
  await page.goto("/javascript/not-a-concept");
  await expect(page.getByRole("heading", { name: "No page here." })).toBeVisible();
  await expect(page.getByText("/javascript/not-a-concept")).toBeVisible();
  await expect(page).toHaveTitle("Page not found · CodeRetain");

  // the escape hatch is a real link home
  await page.getByRole("link", { name: "← back to all concepts" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: /Stop relearning/ })).toBeVisible();
});
