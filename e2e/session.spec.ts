import { test, expect, type Page } from "@playwright/test";
import { SYLLABUS_ORDER, trackConcepts } from "../src/content/concepts";
import {
  chainedNext,
  conceptById,
  conceptPath,
  editorItemByKey,
  replaceEditorCode,
  runAndExpect,
  seedProgress,
  type SeededMemory,
  takeRefresher,
} from "./helpers";

// Today's session card and the skill map: the two surfaces that tell a
// returning learner what to do next. Everything they show is derived — the
// queue is the scheduler's due list, the new concept is the prerequisite
// graph's — so what these specs are really pinning is that the card's promise
// and the app's behaviour are the same answer, read twice.
//
// planSession's five kinds each get a state here. The unit coverage in
// src/engine/session.test.ts decides which kind a given memory produces; this
// decides what the learner then sees and where the button goes.

/** Every concept started, so the prerequisite graph has nothing left to offer. */
function wholeCurriculum(over: SeededMemory): Record<string, SeededMemory> {
  return Object.fromEntries(SYLLABUS_ORDER.map((c) => [c.id, { ...over }]));
}

/** The lesson the course opens on — first concept of the first track. */
const FIRST = SYLLABUS_ORDER[0];

// the section's accessible name comes from its heading, which is typeset with
// a curly apostrophe
const card = (page: Page) => page.getByRole("region", { name: /Today.s session/ });
const steps = (page: Page) => card(page).getByRole("listitem");
const map = (page: Page) => page.getByRole("dialog", { name: "Skill map" });

test.describe("today's session card", () => {
  test("first run: start here, and the button opens the recommended lesson", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(card(page)).toContainText("Start here");
    await expect(card(page)).toContainText(
      "passing the first challenge books its first review",
    );
    // nothing is scheduled, so the queue is the new concept alone
    const first = chainedNext([]);
    await expect(steps(page)).toHaveCount(1);
    await expect(steps(page).first()).toContainText(first.title);

    await page.getByTestId("start-session").click();
    await expect(page).toHaveURL(conceptPath(first));
  });

  test("reviews and a new concept: the queue names both, in the order it walks them", async ({
    page,
  }) => {
    await seedProgress(page, { closures: { dueInDays: -1, vNext: 1 } });
    await page.goto("/");
    await expect(card(page)).toContainText("Reviews due · 1");
    await expect(card(page)).toContainText("due reviews first, then one new concept");

    const next = chainedNext(["closures"]);
    await expect(steps(page)).toHaveCount(2);
    await expect(steps(page).nth(0)).toContainText(conceptById("closures").title);
    await expect(steps(page).nth(0)).toContainText("review");
    await expect(steps(page).nth(1)).toContainText(next.title);
    await expect(steps(page).nth(1)).toContainText("new concept");
  });

  test("reviews only: says why there is no new concept instead of inventing one", async ({
    page,
  }) => {
    const mem = wholeCurriculum({ dueInDays: 30 });
    mem[FIRST.id] = { dueInDays: -1, vNext: 1 };
    await seedProgress(page, mem);
    await page.goto("/");

    await expect(card(page)).toContainText("Reviews due · 1");
    await expect(card(page)).toContainText(
      "every concept in the curriculum is already started",
    );
    await expect(steps(page)).toHaveCount(1);
    await expect(steps(page).first()).toContainText(FIRST.title);
  });

  test("new only: nothing due, so the session is the one new concept", async ({
    page,
  }) => {
    await seedProgress(page, { closures: { dueInDays: 4 } });
    await page.goto("/");

    await expect(card(page)).toContainText("Nothing due today");
    await expect(card(page)).toContainText("one new concept is ready when you are");
    const next = chainedNext(["closures"]);
    await expect(steps(page)).toHaveCount(1);
    await expect(steps(page).first()).toContainText(next.title);

    await page.getByTestId("start-session").click();
    await expect(page).toHaveURL(conceptPath(next));
  });

  test("caught up: no call to action at all, and the map is offered instead", async ({
    page,
  }) => {
    await seedProgress(page, wholeCurriculum({ dueInDays: 30 }));
    await page.goto("/");

    await expect(card(page)).toContainText("All caught up");
    await expect(page.getByTestId("start-session")).toHaveCount(0);
    await expect(page.getByTestId("start-reviews")).toHaveCount(0);
    // there is no work, and the map is the only view that can explain why
    await page.getByTestId("open-map").click();
    await expect(map(page)).toBeVisible();
  });
});

test.describe("focus track", () => {
  test("names the track new lessons come from, and the card follows", async ({
    page,
  }) => {
    // js is started, so without a focus the next concept comes from js
    await seedProgress(page, { closures: { dueInDays: 30 } });
    await page.goto("/");
    await expect(steps(page).first()).toContainText(chainedNext(["closures"]).title);

    await page.goto("/vue");
    const focus = page.getByTestId("focus-track");
    await expect(focus).toHaveText("Focus this track");
    await focus.click();
    await expect(focus).toHaveText("Focused");

    const vueFirst = trackConcepts("vue")[0];
    await page.goto("/");
    await expect(steps(page).first()).toContainText(vueFirst.title);
    await page.getByTestId("start-session").click();
    await expect(page).toHaveURL(conceptPath(vueFirst));

    // and it survives a reload, because it is persisted state
    await page.goto("/vue");
    await expect(page.getByTestId("focus-track")).toHaveText("Focused");
  });

  test("starting a lesson from a track page adopts that track", async ({ page }) => {
    await page.goto("/typescript");
    await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");
    const tsFirst = trackConcepts("ts")[0];
    await page.getByRole("button", { name: `Learn: ${tsFirst.title}` }).click();
    await expect(page).toHaveURL(conceptPath(tsFirst));

    await page.goto("/typescript");
    await expect(page.getByTestId("focus-track")).toHaveText("Focused");
    // only the track it was started from; the others are unchanged
    await page.goto("/vue");
    await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");
  });

  test("clearing it goes back to no preference, and the clear sticks", async ({
    page,
  }) => {
    await page.goto("/react");
    await page.getByTestId("focus-track").click();
    await expect(page.getByTestId("focus-track")).toHaveText("Focused");
    await page.getByTestId("focus-track").click();
    await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");

    await page.goto("/react");
    await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");
    await page.goto("/");
    await expect(steps(page).first()).toContainText(FIRST.title);
  });
});

test.describe("the skill map's labels", () => {
  test("recommended next names one concept, and it is the one the card would open", async ({
    page,
  }) => {
    await seedProgress(page, { closures: { dueInDays: 30 } });
    await page.goto("/");
    await page.getByRole("button", { name: /Skill map/ }).click();

    const next = chainedNext(["closures"]);
    const rec = page.getByTestId("map-recommended");
    await expect(rec).toContainText("Recommended next");
    await expect(rec).toContainText(next.title);
    // exactly one node in the map carries the badge
    await expect(map(page).getByText("recommended next", { exact: true })).toHaveCount(1);

    await page.getByTestId("map-recommended-learn").click();
    await expect(page).toHaveURL(conceptPath(next));
  });

  test("a focus track moves the map's recommendation with the card's, and clearing it moves both back", async ({
    page,
  }) => {
    // fresh profile — nothing started, so the only thing that can separate the
    // two surfaces is whether both of them know about the focus track
    await page.goto("/vue");
    await page.getByTestId("focus-track").click();
    await expect(page.getByTestId("focus-track")).toHaveText("Focused");

    const vueFirst = trackConcepts("vue")[0];
    await page.goto("/");
    await expect(steps(page).first()).toContainText(vueFirst.title);
    await page.getByRole("button", { name: /Skill map/ }).click();
    await expect(page.getByTestId("map-recommended")).toContainText(vueFirst.title);
    await expect(map(page).getByTestId(`map-node-${vueFirst.id}`)).toContainText(
      "recommended next",
    );
    await expect(map(page).getByText("recommended next", { exact: true })).toHaveCount(1);

    await page.goto("/vue");
    await page.getByTestId("focus-track").click();
    await expect(page.getByTestId("focus-track")).toHaveText("Focus this track");

    await page.goto("/");
    await expect(steps(page).first()).toContainText(FIRST.title);
    await page.getByRole("button", { name: /Skill map/ }).click();
    await expect(page.getByTestId("map-recommended")).toContainText(FIRST.title);
    await expect(map(page).getByTestId(`map-node-${FIRST.id}`)).toContainText(
      "recommended next",
    );
  });

  test("a locked node says what it is waiting on, and stops saying it once that is done", async ({
    page,
  }) => {
    // promises is the first concept in the curriculum with a prerequisite
    const locked = conceptById("promises");
    const [blockerId] = locked.meta.prerequisites;
    const blocker = conceptById(blockerId);

    await page.goto("/");
    await page.getByRole("button", { name: /Skill map/ }).click();
    // by concept id, not by title: a checkpoint node's "builds on" line names
    // the concepts it mixes, so several nodes now carry any given title
    const node = map(page).getByTestId(`map-node-${locked.id}`);
    await expect(node).toContainText(`locked · finish ${blocker.title} first`);
    // locked is a label, not a barrier — the node still opens
    await expect(node).toBeEnabled();

    // the same node, once the prerequisite is finished
    await page.evaluate(() => localStorage.clear());
    await seedProgress(page, { [blockerId]: { dueInDays: 30 } });
    await page.goto("/");
    await page.getByRole("button", { name: /Skill map/ }).click();
    const unlocked = map(page).getByTestId(`map-node-${locked.id}`);
    await expect(unlocked).not.toContainText("locked ·");
    await expect(unlocked).toContainText(`builds on ${blocker.title}`);
  });
});

test("the session runs the way the card described it: the review, then the new concept", async ({
  page,
}) => {
  const item = editorItemByKey("closures.v2");
  await seedProgress(page, { closures: { dueInDays: -1, vNext: 1 } });
  await page.goto("/");

  // read the plan off the card, then walk it
  const promised = await steps(page).nth(1).textContent();
  const next = chainedNext(["closures"]);
  expect(promised).toContain(next.title);

  await page.getByTestId("start-reviews").click();
  await expect(page.getByTestId("challenge-mode")).toHaveText("review");
  await replaceEditorCode(page, item.solution);
  await runAndExpect(page, /tests 4\/4 passing/);
  await page.getByTestId("rate-easy").click();

  // the continue button names the destination, and goes there — no trip back
  // through home to press Start session a second time
  await expect(page.getByTestId("outcome-continue")).toHaveText(`Learn ${next.title} ↩`);
  await page.getByTestId("outcome-continue").click();
  await expect(page).toHaveURL(conceptPath(next));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.title);
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.lessonTitle);
});

// D12: bounded catch-up sessions. The arithmetic (which reviews get walked,
// when the queue stays reviews-only) is unit-tested in engine/session.test.ts
// and the store's bookkeeping in state/store-session.test.ts; this is the one
// pass that drives an actual bounded walk through the real UI.
test.describe("bounded catch-up sessions", () => {
  // five gradable now, seven more due but never touched — twelve total, more
  // than twice the bound of five, so the queue itself stays the reviews-only
  // reason once it's chosen
  const COMPLETING = ["closures", "arrays", "promises", "this", "coercion"];
  const UNTOUCHED = [
    "tdz",
    "r-stale",
    "r-deps",
    "r-batch",
    "r-ref",
    "r-cleanup",
    "v-ref",
  ];
  const ALL = [...COMPLETING, ...UNTOUCHED];

  test("choosing 5 walks only 5, in order, and leaves the rest due untouched", async ({
    page,
  }) => {
    const mem = Object.fromEntries(
      ALL.map((id, i) => [id, { dueInDays: -(ALL.length - i), vNext: 1 }]),
    );
    await seedProgress(page, mem);
    await page.goto("/");

    await expect(card(page)).toContainText(`Reviews due · ${ALL.length}`);
    const chooser = card(page).getByRole("radiogroup", { name: "catch up on" });
    await expect(chooser).toBeVisible();
    await expect(page.getByTestId("session-bound-5")).toBeVisible();
    await expect(page.getByTestId("session-bound-10")).toBeVisible();
    await expect(page.getByTestId("session-bound-all")).toBeVisible();

    await page.getByTestId("session-bound-5").click();
    await expect(page.getByTestId("session-bound-5")).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // the queue now names exactly the five about to be walked — no new
    // concept, even though one is unlocked — and says why
    await expect(steps(page)).toHaveCount(5);
    for (let i = 0; i < COMPLETING.length; i++) {
      await expect(steps(page).nth(i)).toContainText(conceptById(COMPLETING[i]).title);
      await expect(steps(page).nth(i)).toContainText("review");
    }
    await expect(card(page)).not.toContainText("new concept");
    await expect(card(page)).toContainText("more than double the 5 you picked");
    await expect(card(page)).toContainText("stays reviews only");

    await page.getByTestId("start-reviews").click();
    for (let i = 0; i < COMPLETING.length; i++) {
      const id = COMPLETING[i];
      const item = editorItemByKey(`${id}.v2`);
      await expect(page.getByTestId("challenge-mode")).toHaveText("review");
      await replaceEditorCode(page, item.solution);
      await runAndExpect(page, /tests \d+\/\d+ passing/);
      await page.getByTestId("rate-easy").click();
      if (i < COMPLETING.length - 1) {
        // still inside the bound — the walk keeps going, not to new material
        await expect(page.getByTestId("outcome-continue")).toContainText("Next review");
      } else {
        // the fifth pass spends the bound; the rest stays due, and the
        // button says so instead of quietly opening the new concept
        await expect(page.getByTestId("outcome-continue")).toContainText(
          `${UNTOUCHED.length} still due`,
        );
      }
      await page.getByTestId("outcome-continue").click();
    }

    // back home: the headline is the true remainder. The chooser's own pick
    // is sticky, so "All due" is picked again to see the whole queue — every
    // untouched concept is still named in it, nothing was discarded.
    await expect(page).toHaveURL("/");
    await expect(card(page)).toContainText(`Reviews due · ${UNTOUCHED.length}`);
    await page.getByTestId("session-bound-all").click();
    for (const id of UNTOUCHED) {
      await expect(card(page)).toContainText(conceptById(id).title);
    }
  });

  test("the chooser is one tab stop, and the arrows choose within it", async ({
    page,
  }) => {
    const mem = Object.fromEntries(
      ALL.map((id, i) => [id, { dueInDays: -(ALL.length - i), vNext: 1 }]),
    );
    await seedProgress(page, mem);
    await page.goto("/");

    const five = page.getByTestId("session-bound-5");
    const ten = page.getByTestId("session-bound-10");
    const all = page.getByTestId("session-bound-all");

    // "All due" is the untouched default, so it is the one option in the tab
    // order — reaching the group costs one Tab, not three
    await expect(all).toHaveAttribute("aria-checked", "true");
    await expect(all).toHaveAttribute("tabindex", "0");
    await expect(five).toHaveAttribute("tabindex", "-1");
    await expect(ten).toHaveAttribute("tabindex", "-1");

    // selection follows focus, and the end wraps round to the start
    await all.focus();
    await page.keyboard.press("ArrowRight");
    await expect(five).toBeFocused();
    await expect(five).toHaveAttribute("aria-checked", "true");
    await expect(all).toHaveAttribute("aria-checked", "false");
    await expect(all).toHaveAttribute("tabindex", "-1");
    await expect(five).toHaveAttribute("tabindex", "0");
    // and the card is showing the choice, not just announcing it
    await expect(steps(page)).toHaveCount(5);

    await page.keyboard.press("ArrowRight");
    await expect(ten).toBeFocused();
    await expect(ten).toHaveAttribute("aria-checked", "true");

    // back the other way, wrapping past the start
    await page.keyboard.press("ArrowLeft");
    await expect(five).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(all).toBeFocused();
    await expect(all).toHaveAttribute("aria-checked", "true");

    await page.keyboard.press("Home");
    await expect(five).toBeFocused();
    await page.keyboard.press("End");
    await expect(all).toBeFocused();
  });
});
