import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, toEnvelope } from "./persistence";
import { DAY, localDayNumber } from "../engine/scheduler";
import { CONCEPTS, TRACKS } from "../content/concepts";
import type { MemoryState } from "../types";

// The home screen's one button, driven through the store. The selection rules
// themselves are unit-tested in src/engine/session.test.ts; this pins down that
// pressing "Start session" lands where the plan said it would.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const seen = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 4,
  difficulty: 0.3,
  dueAt: T0 + 4 * DAY,
  reps: 2,
  lapses: 0,
  vNext: 0,
  ...over,
});

let map: Map<string, string>;

function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({ results: [{ name: "t", pass: true }] }),
    probe: async () => true,
  }));
}

function seedMem(mem: Record<string, MemoryState>) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 2,
      mem,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("startSession", () => {
  it("first run: opens the lesson for the recommended concept, no reviews", () => {
    const s = makeStore();
    s.init();
    const plan = s.sessionPlan();
    expect(plan.kind).toBe("first-run");
    s.startSession();
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe(plan.newConcept!.id);
  });

  it("a due review takes priority over the new concept", () => {
    seedMem({ closures: seen({ dueAt: T0 - DAY }) });
    const s = makeStore();
    s.init();
    const plan = s.sessionPlan();
    expect(plan.kind).toBe("reviews-and-new");
    expect(plan.due.map((c) => c.id)).toEqual(["closures"]);
    s.startSession();
    expect(s.state.view).toBe("challenge");
    expect(s.state.mode).toBe("review");
    expect(s.state.conceptId).toBe("closures");
  });

  it("nothing due: falls through to the one new concept the graph has cleared", () => {
    seedMem({ closures: seen() });
    const s = makeStore();
    s.init();
    const plan = s.sessionPlan();
    expect(plan.kind).toBe("new-only");
    s.startSession();
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe(plan.newConcept!.id);
    expect(s.unmetPrerequisites(plan.newConcept!)).toEqual([]);
  });

  it("nothing to do at all: opens the map rather than pretending there is work", () => {
    const mem: Record<string, MemoryState> = {};
    for (const c of CONCEPTS) mem[c.id] = seen({ dueAt: T0 + 30 * DAY });
    seedMem(mem);
    const s = makeStore();
    s.init();
    expect(s.sessionPlan().kind).toBe("caught-up");
    s.startSession();
    expect(s.state.view).toBe("home");
    expect(s.state.mapOpen).toBe(true);
  });

  it("the recommended concept is never one with an unfinished prerequisite", () => {
    // walk the whole curriculum the way the button does
    const s = makeStore();
    s.init();
    const mem: Record<string, MemoryState> = {};
    for (let i = 0; i < s.concepts.length; i++) {
      const next = s.recommendedNext();
      expect(next, `stalled after ${i} concepts`).not.toBeNull();
      expect(s.unmetPrerequisites(next!)).toEqual([]);
      mem[next!.id] = seen();
      const envelope = toEnvelope(
        {
          mem: { ...mem },
          clockOffset: 0,
          streak: { count: 0, last: null },
          drafts: {},
          focusTrackId: null,
          practicedAt: {},
        },
        T0,
      );
      expect(s.importProgress(JSON.stringify(envelope))).toBe(true);
    }
    expect(s.recommendedNext()).toBeNull();
  });
});

// The track page's per-section counters. What matters is that they count the
// section they were asked about and nothing else, and that they use the same
// two measures the skill map reports over the whole curriculum.
describe("sectionProgress", () => {
  const jsTrack = TRACKS.find((t) => t.id === "js")!;
  const firstSection = jsTrack.sections[0];

  it("an untouched section is all zeroes but knows its size", () => {
    const s = makeStore();
    s.init();
    expect(s.sectionProgress("js", 0)).toEqual({
      introduced: 0,
      durable: 0,
      total: firstSection.conceptIds.length,
    });
  });

  it("counts introduced and durable separately", () => {
    const [first, second] = firstSection.conceptIds;
    seedMem({
      // completed but still shaky: introduced, not durable
      [first]: seen({ reps: 1, stability: 2 }),
      // enough reps and stability to be durable
      [second]: seen({ reps: 5, stability: 40, dueAt: T0 + 40 * DAY }),
    });
    const s = makeStore();
    s.init();
    const p = s.sectionProgress("js", 0);
    expect(p.introduced).toBe(2);
    expect(p.durable).toBe(1);
    expect(p.total).toBe(firstSection.conceptIds.length);
  });

  it("counts only its own section", () => {
    seedMem({ [firstSection.conceptIds[0]]: seen() });
    const s = makeStore();
    s.init();
    expect(s.sectionProgress("js", 0).introduced).toBe(1);
    expect(s.sectionProgress("js", 1).introduced).toBe(0);
  });

  it("a section index that does not exist reads as empty rather than throwing", () => {
    const s = makeStore();
    s.init();
    expect(s.sectionProgress("js", 99)).toEqual({
      introduced: 0,
      durable: 0,
      total: 0,
    });
  });
});

// The home page's track cards. Same two measures as sectionProgress, over
// the whole track rather than one section, plus a due count of its own.
describe("trackProgress", () => {
  const jsTotal = CONCEPTS.filter((c) => c.track === "js").length;

  it("an untouched track is all zeroes but knows its size", () => {
    const s = makeStore();
    s.init();
    expect(s.trackProgress("js")).toEqual({
      introduced: 0,
      durable: 0,
      total: jsTotal,
      due: 0,
    });
  });

  it("counts introduced, durable and due across every section of the track", () => {
    const jsTrack = TRACKS.find((t) => t.id === "js")!;
    const [first, second] = jsTrack.sections[0].conceptIds;
    const [third] = jsTrack.sections[1].conceptIds;
    seedMem({
      // completed but still shaky: introduced, not durable
      [first]: seen({ reps: 1, stability: 2 }),
      // enough reps and stability to be durable
      [second]: seen({ reps: 5, stability: 40, dueAt: T0 + 40 * DAY }),
      // introduced, durable, and overdue — the "1 due" clause reads this
      [third]: seen({ reps: 5, stability: 40, dueAt: T0 - DAY }),
    });
    const s = makeStore();
    s.init();
    const p = s.trackProgress("js");
    expect(p.introduced).toBe(3);
    expect(p.durable).toBe(2);
    expect(p.total).toBe(jsTotal);
    expect(p.due).toBe(1);
  });

  it("counts only its own track", () => {
    seedMem({ closures: seen() });
    const s = makeStore();
    s.init();
    expect(s.trackProgress("js").introduced).toBe(1);
    expect(s.trackProgress("react").introduced).toBe(0);
  });
});

// recommendedNext scoped to one track — what the home page's track cards
// continue into once nothing in the track is due.
describe("trackRecommendedNext", () => {
  it("recommends the track's own start-here concept when nothing is started", () => {
    const s = makeStore();
    s.init();
    expect(s.trackRecommendedNext("react")!.id).toBe(
      TRACKS.find((t) => t.id === "react")!.startHereId,
    );
  });

  it("never crosses into another track", () => {
    const s = makeStore();
    s.init();
    for (const t of TRACKS) {
      expect(s.trackRecommendedNext(t.id)!.track).toBe(t.id);
    }
  });

  it("is null once the whole track is completed", () => {
    const mem: Record<string, MemoryState> = {};
    for (const c of CONCEPTS.filter((c) => c.track === "ts")) mem[c.id] = seen();
    seedMem(mem);
    const s = makeStore();
    s.init();
    expect(s.trackRecommendedNext("ts")).toBeNull();
  });
});

// Focus is persisted learner state (schema v4). What matters here is that the
// store's own plan honours it and that it survives a reload — the ranking
// itself is unit-tested in src/engine/session.test.ts.
describe("focus track", () => {
  it("steers the new concept, and the choice is still there next session", () => {
    const s = makeStore();
    s.init();
    expect(s.state.focusTrackId).toBeNull();
    expect(s.recommendedNext()!.track).toBe("js");

    s.setFocusTrack("vue");
    expect(s.recommendedNext()!.track).toBe("vue");
    expect(s.sessionPlan().newConcept!.track).toBe("vue");

    const reopened = makeStore();
    reopened.init();
    expect(reopened.state.focusTrackId).toBe("vue");
    expect(reopened.recommendedNext()!.track).toBe("vue");
  });

  it("clears back to no preference, and that persists too", () => {
    const s = makeStore();
    s.init();
    s.setFocusTrack("ts");
    s.setFocusTrack(null);

    const reopened = makeStore();
    reopened.init();
    expect(reopened.state.focusTrackId).toBeNull();
    expect(reopened.recommendedNext()!.track).toBe("js");
  });

  it("starting a lesson from a track page commits to that track", () => {
    const s = makeStore();
    s.init();
    s.openTrack("react");
    expect(s.state.view).toBe("track");
    s.openLesson("r-batch");
    expect(s.state.focusTrackId).toBe("react");
  });

  it("starting a lesson from anywhere else leaves the choice alone", () => {
    const s = makeStore();
    s.init();
    s.setFocusTrack("vue");
    s.openLesson("r-batch");
    expect(s.state.focusTrackId).toBe("vue");
  });
});

// Where a committed review continues to, and what the button calls itself.
// Both read Store.continueTarget, so pinning the destination pins the label.
describe("continueAfter", () => {
  // vNext 1 throughout: every concept's variants[0] is a predict, which the
  // fake sandbox's one generic passing test would not honestly grade, and
  // variants[1] is an editor item everywhere
  const review = (over: Partial<MemoryState> = {}) => seen({ vNext: 1, ...over });

  /** Drive one seeded review to a committed pass. */
  async function passReview(s: Store, id: string): Promise<void> {
    s.reviewNow(id);
    await s.runTests();
    expect(s.state.passed).toBe(true);
    s.rate(false);
    expect(s.state.sessionDone).toBe(true);
  }

  it("another review is due: the queue keeps going", async () => {
    const [a, b] = CONCEPTS;
    seedMem({
      [a.id]: review({ dueAt: T0 - DAY }),
      [b.id]: review({ dueAt: T0 - 2 * DAY }),
    });
    const s = makeStore();
    s.init();
    await passReview(s, a.id);

    expect(s.continueTarget()).toEqual({ kind: "review", due: 1 });
    s.continueAfter();
    expect(s.state.view).toBe("challenge");
    expect(s.state.mode).toBe("review");
    expect(s.state.conceptId).toBe(b.id);
  });

  it("queue drained: continues into the new concept the session promised", async () => {
    const a = CONCEPTS[0];
    seedMem({ [a.id]: review({ dueAt: T0 - DAY }) });
    const s = makeStore();
    s.init();
    await passReview(s, a.id);

    const next = s.recommendedNext();
    expect(next).not.toBeNull();
    expect(s.continueTarget()).toEqual({ kind: "new", concept: next });
    s.continueAfter();
    // the lesson, not home: routing back through home to press Start session
    // again is the step this removes
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe(next!.id);
  });

  it("queue drained and nothing left to learn: ends on home", async () => {
    const a = CONCEPTS[0];
    const mem: Record<string, MemoryState> = {};
    for (const c of CONCEPTS) mem[c.id] = review({ dueAt: T0 + 30 * DAY });
    mem[a.id] = review({ dueAt: T0 - DAY });
    seedMem(mem);
    const s = makeStore();
    s.init();
    await passReview(s, a.id);

    expect(s.recommendedNext()).toBeNull();
    expect(s.continueTarget()).toEqual({ kind: "done" });
    s.continueAfter();
    expect(s.state.view).toBe("home");
  });

  it("a practice run was never a planned session, so it still ends on home", async () => {
    const a = CONCEPTS[0];
    seedMem({ [a.id]: review({ dueAt: T0 + 4 * DAY }) });
    const s = makeStore();
    s.init();
    s.openLesson(a.id);
    s.startChallenge();
    expect(s.state.mode).toBe("practice");
    await s.runTests();
    expect(s.state.sessionDone).toBe(true);

    // a new concept is available and must not be chained into from practice
    expect(s.recommendedNext()).not.toBeNull();
    expect(s.continueTarget()).toEqual({ kind: "done" });
    s.continueAfter();
    expect(s.state.view).toBe("home");
  });
});

// D12: bounded catch-up sessions. Which reviews get walked and when the
// queue stays reviews-only is unit-tested in engine/session.test.ts; this
// pins how the store carries a chosen bound through an actual walk.
describe("bounded sessions", () => {
  const TWELVE = CONCEPTS.slice(0, 12);

  /** Twelve concepts due, staggered a second apart so dueAt order is
   * unambiguous — TWELVE[0] is walked first, TWELVE[11] last. */
  function seedTwelveDue(): void {
    const mem: Record<string, MemoryState> = {};
    TWELVE.forEach((c, i) => {
      mem[c.id] = seen({ dueAt: T0 - DAY + i * 1000 });
    });
    seedMem(mem);
  }

  /** Resolve the active review without grading it. Giving up still commits —
   * this is about the walk's bookkeeping, not about pass/fail, and it works
   * the same across every concept's runtime, unlike a real graded run. */
  function resolveActive(s: Store): void {
    expect(s.state.mode).toBe("review");
    s.giveUp();
    expect(s.state.sessionDone).toBe(true);
  }

  it("no bound chosen: walks the whole queue, exactly like before this existed", () => {
    seedTwelveDue();
    const s = makeStore();
    s.init();
    s.startSession();
    expect(s.state.conceptId).toBe(TWELVE[0].id);
    for (let i = 0; i < 11; i++) {
      resolveActive(s);
      expect(s.continueTarget()).toEqual({ kind: "review", due: 11 - i });
      s.continueAfter();
      expect(s.state.conceptId).toBe(TWELVE[i + 1].id);
    }
    resolveActive(s);
    expect(s.continueTarget().kind).not.toBe("bounded-done");
  });

  it("a chosen bound caps the walk and leaves the rest due, untouched", () => {
    seedTwelveDue();
    const s = makeStore();
    s.init();
    // schema migration alone touches every record's shape (v2 -> v3 raises
    // difficulty onto the FSRS-6 scale and stamps lastReview), so "untouched"
    // is measured against the store's own post-migration baseline, not the
    // raw pre-migration seed.
    const baseline = { ...s.state.mem };
    s.setSessionBound(5);
    s.startSession();
    expect(s.state.conceptId).toBe(TWELVE[0].id);

    for (let i = 0; i < 4; i++) {
      resolveActive(s);
      expect(s.continueTarget()).toEqual({ kind: "review", due: 11 - i });
      s.continueAfter();
      expect(s.state.conceptId).toBe(TWELVE[i + 1].id);
    }
    resolveActive(s);
    expect(s.continueTarget()).toEqual({ kind: "bounded-done", remaining: 7 });

    // the seven items past the cap kept their exact pre-session memory: no
    // FSRS write, no reordering, nothing discarded
    for (let i = 5; i < 12; i++) {
      expect(s.state.mem[TWELVE[i].id]).toEqual(baseline[TWELVE[i].id]);
    }
    expect(s.dueList().map((c) => c.id)).toEqual(TWELVE.slice(5).map((c) => c.id));

    s.continueAfter();
    expect(s.state.view).toBe("home");
  });

  it("stays reviews-only for the rest of the walk once the queue outruns the bound", () => {
    seedTwelveDue(); // 12 due is more than twice a bound of 5
    const s = makeStore();
    s.init();
    s.setSessionBound(5);
    s.startSession();
    for (let i = 0; i < 4; i++) {
      resolveActive(s);
      s.continueAfter();
    }
    resolveActive(s);
    // a new concept is reachable, but the backlog is the more urgent fact
    expect(s.recommendedNext()).not.toBeNull();
    expect(s.continueTarget()).toEqual({ kind: "bounded-done", remaining: 7 });
  });

  it("a bound wider than the queue behaves exactly like no bound at all", () => {
    seedMem({ [CONCEPTS[0].id]: seen({ dueAt: T0 - DAY }) });
    const s = makeStore();
    s.init();
    s.setSessionBound(10);
    s.startSession();
    resolveActive(s);
    expect(s.continueTarget().kind).not.toBe("bounded-done");
  });
});

// D13: the streak is kept by completing due reviews on due days. An intro is
// not a review — it is never logged, which is exactly why the missed-day check
// can't see one — so it must not mark a due day as handled either.
describe("the streak and first passes", () => {
  const today = localDayNumber(T0);

  function seedWithStreak(mem: Record<string, MemoryState>, streak: object) {
    map.set(
      STORAGE_KEY,
      JSON.stringify({ v: 3, mem, clockOffset: 0, streak, drafts: {} }),
    );
  }

  it("an intro on a day with a review due neither extends the streak nor hides the skipped review", async () => {
    // vNext 1: variants[0] is a predict, which the fake sandbox can't pass
    seedWithStreak(
      { arrays: seen({ dueAt: T0 - DAY / 2, vNext: 1 }) },
      { count: 3, last: today - 1 },
    );
    const s = makeStore();
    s.init();
    s.openLesson("closures");
    s.startChallenge();
    await s.runTests();
    expect(s.state.mem.closures.reps).toBe(1); // the intro did land
    expect(s.state.streak).toEqual({ count: 3, last: today - 1 });

    // the next day, the review that was due yesterday is finally done: the
    // day it sat skipped breaks the streak, as D13 says it does
    vi.setSystemTime(T0 + DAY);
    s.reviewNow("arrays");
    s.giveUp();
    expect(s.state.streak).toEqual({ count: 1, last: today + 1 });
  });

  it("a learner's very first pass still starts the streak", async () => {
    const s = makeStore();
    s.init();
    s.openLesson("closures");
    s.startChallenge();
    await s.runTests();
    expect(s.state.streak).toEqual({ count: 1, last: today });
  });
});
