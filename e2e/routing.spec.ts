import { test, expect } from "@playwright/test";
import { conceptById, takeRefresher } from "./helpers";

// Deep links are load-bearing: the URL decides the first view, a refresh must
// restore it, and the SPA fallback must still say "no page here" for paths
// that resolve to nothing.

test("concept deep link renders the lesson and survives a refresh", async ({ page }) => {
  const c = conceptById("closures");
  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page).toHaveTitle(`${c.title} · CodeRetain`);

  await page.reload();
  // the first-contact choice is per visit, not remembered: an unstarted
  // concept asks again on the next arrival
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
  await expect(page).toHaveURL("/javascript/closures");
});

test("track-id alias is accepted and canonicalised in place", async ({ page }) => {
  const c = conceptById("closures");
  await page.goto("/js/closures");
  await takeRefresher(page);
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

test("the lesson back control returns to the page the lesson was opened from", async ({
  page,
}) => {
  const c = conceptById("closures");

  await page.goto("/javascript");
  await page.getByRole("button", { name: `Learn: ${c.title}` }).click();
  await expect(page).toHaveURL("/javascript/closures");
  await page.getByRole("link", { name: "← back to JavaScript" }).click();
  await expect(page).toHaveURL("/javascript");

  await page.goto("/");
  await page.getByRole("button", { name: `Learn: ${c.title}` }).click();
  await expect(page).toHaveURL("/javascript/closures");
  await page.getByRole("link", { name: "← back to all concepts" }).click();
  await expect(page).toHaveURL("/");

  // a deep link has no originating page: one level up, never a dead end
  await page.goto("/javascript/closures");
  await takeRefresher(page);
  await page.getByRole("link", { name: "← back to JavaScript" }).click();
  await expect(page).toHaveURL("/javascript");

  // and the browser's own back button still just walks history
  await page.goBack();
  await expect(page).toHaveURL("/javascript/closures");
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(c.lessonTitle);
});

test("each route carries its own title, description, and Open Graph tags", async ({
  page,
}) => {
  const c = conceptById("closures");
  const meta = (sel: string) =>
    page.locator(`head > meta[${sel}]`).getAttribute("content");

  await page.goto("/javascript/closures");
  await takeRefresher(page);
  const origin = new URL(page.url()).origin;
  expect(await meta('property="og:title"')).toBe(`${c.title} · CodeRetain`);
  expect(await meta('property="og:type"')).toBe("article");
  expect(await meta('property="og:url"')).toBe(`${origin}/javascript/closures`);
  expect(await meta('name="description"')).toContain(c.short);
  expect(await meta('property="og:description"')).toContain(c.short);
  expect(await meta('name="twitter:card"')).toBe("summary_large_image");
  // the share image is absolute and is a file this origin actually serves
  const image = await meta('property="og:image"');
  expect(image).toBe(`${origin}/og.png`);
  expect(await meta('name="twitter:image"')).toBe(image);
  const served = await page.request.get(image!);
  expect(served.status()).toBe(200);
  expect(served.headers()["content-type"]).toBe("image/png");

  await page.getByRole("link", { name: "← back to JavaScript" }).click();
  expect(await meta('property="og:title"')).toBe("JavaScript · CodeRetain");
  expect(await meta('property="og:type"')).toBe("website");
  expect(await meta('property="og:url"')).toBe(`${origin}/javascript`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${origin}/javascript`,
  );
});
