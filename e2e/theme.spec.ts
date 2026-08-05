import { test, expect, type Page } from "@playwright/test";

// The header toggle and the settings radios are two views of one preference.
// The store tests prove the module notifies; only a browser proves the two
// controls actually move together, that the choice survives a reload, and that
// `prefers-color-scheme` reaches the page at all — Playwright's emulateMedia is
// the only honest way to flip the OS out from under a running app.
//
// Everything here asserts on `<html data-theme>` rather than on a computed
// color. The attribute is the contract; which oklch value it selects is
// tokens.css's business and contrast.test.ts's.

const APPEARANCE_KEY = "coderetain-appearance";

const theme = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.documentElement.dataset.theme ?? null);

const toggle = (page: Page) => page.getByTestId("theme-toggle");

const openSettings = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Progress & privacy" }).click();
  await expect(page.getByRole("dialog", { name: "Your progress" })).toBeVisible();
};

const themeRadio = (page: Page, name: string) =>
  page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name });

test("the toggle flips the theme and says where it will take you next", async ({
  page,
}) => {
  await page.goto("/");
  expect(await theme(page)).toBe("light");

  // the icon shows the destination, so the label has to as well or they
  // contradict each other on the same button
  await expect(toggle(page)).toHaveAttribute("aria-label", "Switch to dark theme");
  await toggle(page).click();

  expect(await theme(page)).toBe("dark");
  await expect(toggle(page)).toHaveAttribute("aria-label", "Switch to light theme");

  await toggle(page).click();
  expect(await theme(page)).toBe("light");
});

test("the choice outlives the tab", async ({ page }) => {
  await page.goto("/");
  await toggle(page).click();
  expect(await theme(page)).toBe("dark");

  await page.reload();
  expect(await theme(page)).toBe("dark");
  await expect(toggle(page)).toHaveAttribute("aria-label", "Switch to light theme");
});

test("the header and the settings panel show one preference, not two", async ({
  page,
}) => {
  await page.goto("/");
  await openSettings(page);
  await expect(themeRadio(page, "Light")).toHaveAttribute("aria-checked", "true");

  // panel to header
  await themeRadio(page, "Dark").click();
  expect(await theme(page)).toBe("dark");
  await expect(toggle(page)).toHaveAttribute("aria-label", "Switch to light theme");

  // header to panel, with the panel still open — this is the direction that
  // fails the moment either control keeps the theme in its own state
  await toggle(page).click();
  await expect(themeRadio(page, "Light")).toHaveAttribute("aria-checked", "true");
  await expect(themeRadio(page, "Dark")).toHaveAttribute("aria-checked", "false");
});

test("one click leaves system for the theme that was on screen", async ({ page }) => {
  // three states don't fit in one button, so the toggle resolves "system" to
  // whichever theme it is currently showing and flips from there. Following a
  // dark OS, the click has to land on light — not on dark again, which is what
  // a naive `theme === "dark" ? "light" : "dark"` on the stored preference does
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await openSettings(page);
  await themeRadio(page, "System").click();
  expect(await theme(page)).toBe("dark");

  await toggle(page).click();

  expect(await theme(page)).toBe("light");
  await expect(themeRadio(page, "Light")).toHaveAttribute("aria-checked", "true");
});

test("following the system, the OS changing repaints a running page", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await openSettings(page);
  await themeRadio(page, "System").click();
  expect(await theme(page)).toBe("light");

  await page.emulateMedia({ colorScheme: "dark" });

  // the stored preference never moved; what it resolves to did, and both the
  // document and the toggle have to notice
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(toggle(page)).toHaveAttribute("aria-label", "Switch to light theme");
  await expect(themeRadio(page, "System")).toHaveAttribute("aria-checked", "true");
});

test("a theme picked in one tab reaches the other", async ({ page, context }) => {
  // pages of one context, because that is what shares a localStorage — two
  // contexts are two storage partitions and would pass this while proving
  // nothing (same reasoning as multitab.spec.ts)
  const other = await context.newPage();
  await other.goto("/");
  await page.goto("/");
  expect(await theme(other)).toBe("light");

  await page.getByTestId("theme-toggle").click();
  expect(await theme(page)).toBe("dark");

  await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(other.getByTestId("theme-toggle")).toHaveAttribute(
    "aria-label",
    "Switch to light theme",
  );
});

test("a corrupt preference falls back instead of blocking the app", async ({ page }) => {
  await page.addInitScript((k) => {
    try {
      localStorage.setItem(k, "{not json");
    } catch {
      /* opaque origin */
    }
  }, APPEARANCE_KEY);

  await page.goto("/");
  expect(await theme(page)).toBe("light");
  await expect(toggle(page)).toBeVisible();
});
