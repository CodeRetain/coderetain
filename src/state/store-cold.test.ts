import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import { CONCEPTS, conceptById } from "../content/concepts";

// Cold diagnostics: testing out of a refresher, per docs/cold-diagnostics.md.
//
// The measurement is the whole feature, so what these pin down is not the
// affordance but what each route through it is worth to the scheduler: an
// unaided cold pass is an Easy first exposure and books a first review a week
// out, a hinted one is the same Good the read-then-pass path earns, and a miss
// opens the lesson and stops the burned item coming back.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();
const CONCEPT = "closures";

let map: Map<string, string>;

/** Grades every run green, which is what makes "did they use a hint" the only
 * variable these specs are moving. */
function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({ results: [{ name: "t", pass: true }] }),
    probe: async () => true,
  }));
}

/** A store that fails the first run and passes afterwards. */
function makeFlakyStore(): Store {
  let first = true;
  return new Store(() => ({
    run: async () => {
      const pass = !first;
      first = false;
      return { results: [{ name: "t", pass }] };
    },
    probe: async () => true,
  }));
}

const started = (s: Store) => s.init();

/**
 * One learner's first contact with `closures`, from an empty profile.
 *
 * The profile has to be empty per run: two stores over one localStorage stub
 * are two tabs, and the second would load the first one's finished concept
 * rather than meeting it for the first time.
 */
async function firstPass(opts: { cold: boolean; hint?: boolean }) {
  map.clear();
  const s = makeStore();
  started(s);
  s.openLesson(CONCEPT);
  if (opts.cold) {
    s.startCold();
  } else {
    s.chooseRefresh();
    s.startChallenge();
  }
  if (opts.hint) s.revealHint(1);
  await s.runTests();
  return s;
}

/** A concept whose first variant is an editor item — the fake sandbox cannot
 * honestly grade a predict, and every concept's variants[0] is one. */
const EDITOR_VARIANT_CONCEPT = () => {
  const c = CONCEPTS.find((x) => x.variants[0].kind !== "predict");
  if (!c) throw new Error("no concept with an editor first variant");
  return c;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
  map.delete(STORAGE_KEY);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the first-contact choice", () => {
  it("an unstarted concept withholds the lesson until it is asked for", () => {
    const s = makeStore();
    started(s);
    s.openLesson(CONCEPT);
    const c = conceptById(CONCEPT)!;

    expect(s.lessonRevealed(c)).toBe(false);
    s.chooseRefresh();
    expect(s.lessonRevealed(c)).toBe(true);
  });

  it("a started concept never sees the choice", async () => {
    const s = makeStore();
    started(s);
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();

    s.openLesson(CONCEPT);
    expect(s.lessonRevealed(conceptById(CONCEPT)!)).toBe(true);
  });

  it("navigating away ends the choice rather than remembering it", () => {
    const s = makeStore();
    started(s);
    s.openLesson(CONCEPT);
    s.chooseRefresh();
    s.goHome();
    s.openLesson(CONCEPT);

    expect(s.lessonRevealed(conceptById(CONCEPT)!)).toBe(false);
  });

  it("a cold attempt enters the intro with the lesson unread", () => {
    const s = makeStore();
    started(s);
    s.openLesson(CONCEPT);
    s.startCold();

    expect(s.state.view).toBe("challenge");
    expect(s.state.mode).toBe("intro");
    expect(s.state.coldAttempt).toBe(true);
    expect(s.item()!.key).toBe(conceptById(CONCEPT)!.intro.key);
  });
});

describe("what a cold attempt is worth", () => {
  it("a clean cold pass seeds the schedule further out than a read-then-pass", async () => {
    const coldMem = (await firstPass({ cold: true })).state.mem[CONCEPT];
    const warmMem = (await firstPass({ cold: false })).state.mem[CONCEPT];
    expect(coldMem.reps).toBe(1);
    expect(warmMem.reps).toBe(1);
    // Easy against Good: 8.3 days of initial stability against 2.3. The
    // numbers are FSRS's, asserted as an ordering rather than as constants —
    // pinning them here would mean re-blessing this spec whenever the weights
    // are refitted.
    expect(coldMem.stability).toBeGreaterThan(warmMem.stability);
    expect(coldMem.dueAt! - T0).toBeGreaterThan(6 * DAY);
    expect(warmMem.dueAt! - T0).toBeLessThan(4 * DAY);
  });

  it("the outcome says why the interval is longer, without congratulating a hint", async () => {
    const s = await firstPass({ cold: true });
    expect(s.state.outcome!.detail).toContain("without the lesson");
  });

  it("a hinted cold pass is the ordinary first exposure, not an easy one", async () => {
    const hinted = await firstPass({ cold: true, hint: true });
    const hintedMem = hinted.state.mem[CONCEPT];
    const warmMem = (await firstPass({ cold: false })).state.mem[CONCEPT];

    expect(hintedMem.stability).toBe(warmMem.stability);
    expect(hinted.state.outcome!.detail).not.toContain("without the lesson");
  });

  it("a cold attempt that failed first is not an easy one either", async () => {
    map.clear();
    const s = makeFlakyStore();
    started(s);
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();
    expect(s.state.passed).toBe(false);
    await s.runTests();
    const retriedMem = s.state.mem[CONCEPT];

    const warmMem = (await firstPass({ cold: false })).state.mem[CONCEPT];
    expect(retriedMem.stability).toBe(warmMem.stability);
  });
});

describe("what a cold miss does", () => {
  it("opens the refresher it was hiding", async () => {
    const s = makeFlakyStore();
    started(s);
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();

    expect(s.state.passed).toBe(false);
    expect(s.state.refreshChosen).toBe(CONCEPT);
  });

  it("and the challenge after the refresher is a different item", async () => {
    const s = makeFlakyStore();
    started(s);
    s.openLesson(CONCEPT);
    s.startCold();
    const burned = s.item()!.key;
    await s.runTests();

    // back to the lesson, read it, then the challenge again
    s.openRefresher();
    s.startChallenge();

    const c = conceptById(CONCEPT)!;
    expect(burned).toBe(c.intro.key);
    expect(s.item()!.key).not.toBe(burned);
    // still a first exposure: the concept has never been introduced
    expect(s.state.mode).toBe("intro");
    expect(s.state.coldAttempt).toBe(false);
  });

  it("and that second attempt still introduces the concept", async () => {
    // a concept whose first variant is an editor item: the fake sandbox can
    // grade that, and the post-refresher item is by construction not the intro
    const c = EDITOR_VARIANT_CONCEPT();
    const s = makeFlakyStore();
    started(s);
    s.openLesson(c.id);
    s.startCold();
    await s.runTests();
    s.openRefresher();
    s.startChallenge();
    expect(s.item()!.key).toBe(c.variants[0].key);
    await s.runTests();

    expect(s.state.mem[c.id].reps).toBe(1);
    expect(s.state.outcome!.kind).toBe("learned");
  });
});
