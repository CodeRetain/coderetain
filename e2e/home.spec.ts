import { test, expect, type Page } from "@playwright/test";
import { TRACKS, trackConcepts } from "../src/content/concepts";
import { conceptById, conceptPath, seedProgress } from "./helpers";

// Home's course-first layout: a card per track, then one track's syllabus
// underneath. Everything a card shows is derived from the store
// (trackProgress, dueList, trackRecommendedNext), so what matters here is
// that the numbers on screen and the destination a click lands on agree with
// what those functions actually return — not a copy of their arithmetic.

const card = (page: Page, id: string) => page.getByTestId(`track-card-${id}`);
const continueBtn = (page: Page, id: string) => {
  const label = TRACKS.find((t) => t.id === id)!.label;
  return card(page, id).getByRole("button", { name: `Continue in ${label}` });
};

test("a fresh visit shows every track at zero, and the JavaScript syllabus underneath", async ({
  page,
}) => {
  await page.goto("/");
  for (const t of TRACKS) {
    const total = trackConcepts(t.id).length;
    await expect(card(page, t.id)).toContainText(`0/${total} introduced`);
    await expect(card(page, t.id)).toContainText("0 durable");
    // nothing is due yet, so the clause naming it is absent entirely
    await expect(card(page, t.id)).not.toContainText("due");
  }
  // nothing started and no focus set: course order picks the first track
  await expect(page.getByRole("heading", { name: /JavaScript syllabus/ })).toBeVisible();
});

test("a due concept moves the count and becomes what Continue opens", async ({
  page,
}) => {
  const due = trackConcepts("vue")[0]; // v-ref, vue's start-here concept
  await seedProgress(page, { [due.id]: { dueInDays: -1, vNext: 0 } });
  await page.goto("/");

  await expect(card(page, "vue")).toContainText("1 due");

  await continueBtn(page, "vue").click();
  // reviews live at home's own URL, not the concept's — same as any other
  // due review launched from the app (see e2e/session.spec.ts)
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  const item = due.variants[0];
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();

  // and it left focus alone: the due queue is cross-track on purpose, so
  // answering what it served is not a choice about where new work comes from
  await page.goto("/vue");
  await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");
});

test("with nothing due, Continue opens the recommended lesson and adopts the track", async ({
  page,
}) => {
  const first = trackConcepts("react")[0]; // r-batch, react's start-here concept

  await page.goto("/");
  await continueBtn(page, "react").click();
  await expect(page).toHaveURL(conceptPath(first));

  // choosing a card is a commitment to that track, same as opening a lesson
  // from the track page itself
  await page.goto("/react");
  await expect(page.getByTestId("focus-track")).toHaveText("Focused");

  // and home's one syllabus follows the new focus
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /React syllabus/ })).toBeVisible();
});

test("first run: the cards read as the choice they are, and choosing one sets the focus", async ({
  page,
}) => {
  const ts = TRACKS.find((t) => t.id === "ts")!;
  const tsStart = conceptById(ts.startHereId);

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "What do you want to retain?" }),
  ).toBeVisible();

  await continueBtn(page, "ts").click();
  await expect(page).toHaveURL(conceptPath(tsStart));

  await page.goto("/typescript");
  await expect(page.getByTestId("focus-track")).toHaveText("Focused");
});

test("Open track leads to the track page without touching focus", async ({ page }) => {
  await page.goto("/");
  await card(page, "ts")
    .getByRole("link", { name: /Open TypeScript track page/ })
    .click();
  await expect(page).toHaveURL("/typescript");
  await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");
});
