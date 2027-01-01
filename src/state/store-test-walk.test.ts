import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import { SYLLABUS_ORDER, TRACKS, conceptById } from "../content/concepts";
import type { MemoryState } from "../types";

// "Test what I know": chaining a track's cold challenges concept to concept
// from the track page, instead of testing out one concept at a time from
// each lesson (docs/audience-expansion-plan.md E2/E10). This is an
// orchestration layer over the single-concept cold mechanics pinned down in
// store-cold.test.ts — scheduler seeding and the first-contact choice are not
// re-tested here, only the walk driver, the chain, and where it ends.
//
// The js track (closures, this, arrays, promises, coercion, tdz,
// js-checkpoint) is real fixture content, not a stand-in: its own
// prerequisite graph — `this` needs `closures`, `promises` needs `arrays`,
// the checkpoint needs all five — is exactly the shape that makes syllabus
// order and unlock order disagree, which is what most of this exercises.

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

/** Grades every run green, the same fake used across the store specs — code
 * content is never the variable these tests move. */
function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({ results: [{ name: "t", pass: true }] }),
    probe: async () => true,
  }));
}

/** A store that fails the first run and passes afterwards — one cold miss,
 * scripted. */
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

const started = (s: Store) => s.init();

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

describe("nextColdTarget", () => {
  it("walks a track in syllabus order, skipping introduced concepts and respecting prerequisite locks", () => {
    const jsIds = SYLLABUS_ORDER.filter((c) => c.track === "js").map((c) => c.id);
    const order: string[] = [];
    const mem: Record<string, MemoryState> = {};
    for (let i = 0; i < jsIds.length; i++) {
      seedMem(mem);
      const s = makeStore();
      started(s);
      const next = s.nextColdTarget("js");
      expect(next, `stalled after ${order.length} of ${jsIds.length}`).not.toBeNull();
      // never a concept an unfinished prerequisite still gates
      expect(s.unmetPrerequisites(next!)).toEqual([]);
      order.push(next!.id);
      mem[next!.id] = seen({ reps: 1 });
    }
    seedMem(mem);
    const finished = makeStore();
    started(finished);
    expect(finished.nextColdTarget("js")).toBeNull();
    // `this` (index 1) sorts before `arrays` (index 2) in display order but
    // is locked until `closures` passes — order therefore is NOT simply "the
    // next id after the last one" the way an unguarded array walk would give
    expect(order).toEqual([
      "closures",
      "this",
      "arrays",
      "promises",
      "coercion",
      "tdz",
      "js-checkpoint",
    ]);
  });

  it("never crosses into another track", () => {
    const s = makeStore();
    started(s);
    for (const t of TRACKS) {
      const next = s.nextColdTarget(t.id);
      if (next) expect(next.track).toBe(t.id);
    }
  });

  it("is null once every concept in the track is introduced", () => {
    const jsConcepts = TRACKS.flatMap((t) =>
      t.id === "js" ? t.sections.flatMap((sec) => sec.conceptIds) : [],
    );
    seedMem(Object.fromEntries(jsConcepts.map((id) => [id, seen({ reps: 1 })])));
    const s = makeStore();
    started(s);
    expect(s.nextColdTarget("js")).toBeNull();
  });
});

describe("startTestWalk", () => {
  it("freezes total at the eligible count and enters the first target cold", () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    expect(s.state.view).toBe("challenge");
    expect(s.state.mode).toBe("intro");
    expect(s.state.coldAttempt).toBe(true);
    expect(s.state.conceptId).toBe("closures");
    // closures, arrays, coercion, tdz: the four unlocked-and-unstarted
    // concepts at the moment the walk began — `this` and `promises` are
    // still locked, `js-checkpoint` needs everything
    expect(s.testWalkProgress()).toEqual({ n: 1, m: 4 });
  });

  it("does nothing when no concept in the track is eligible", () => {
    const jsConcepts = TRACKS.flatMap((t) =>
      t.id === "js" ? t.sections.flatMap((sec) => sec.conceptIds) : [],
    );
    seedMem(Object.fromEntries(jsConcepts.map((id) => [id, seen({ reps: 1 })])));
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    expect(s.state.view).toBe("track");
    expect(s.state.conceptId).toBeNull();
  });
});

describe("chaining through a walk", () => {
  it("a clean cold pass names the next eligible concept, and continuing enters it cold", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    await s.runTests();
    expect(s.state.passed).toBe(true);
    expect(s.continueTarget()).toEqual({
      kind: "cold-next",
      concept: conceptById("this"),
    });

    s.continueAfter();
    expect(s.state.view).toBe("challenge");
    expect(s.state.mode).toBe("intro");
    expect(s.state.coldAttempt).toBe(true);
    expect(s.state.conceptId).toBe("this");
    expect(s.testWalkProgress()).toEqual({ n: 2, m: 4 });
  });

  it("a cold fail ends the walk: the indicator drops and the refresher opens", async () => {
    const s = makeFlakyStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    await s.runTests();
    expect(s.state.passed).toBe(false);
    expect(s.state.refreshChosen).toBe("closures");
    expect(s.testWalkProgress()).toBeNull();

    // re-clicking "Test what I know" is unaffected by the dead walk: the
    // failed attempt never wrote reps, so the driver still offers the same
    // concept rather than resuming a chain that no longer exists
    expect(s.nextColdTarget("js")!.id).toBe("closures");
  });

  it("the indicator's total never claims fewer than the walk has actually served", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    expect(s.testWalkProgress()).toEqual({ n: 1, m: 4 }); // frozen total: 4

    // `this` and `promises` both unlock mid-walk, past the frozen total —
    // four concepts in, the walk has served all the starting count promised,
    // and the fifth on screen has to grow the total rather than read "4 of 4"
    for (const id of ["closures", "this", "arrays", "promises"]) {
      expect(s.state.conceptId).toBe(id);
      await s.runTests();
      s.continueAfter();
    }
    expect(s.state.conceptId).toBe("coercion");
    expect(s.testWalkProgress()).toEqual({ n: 5, m: 5 });
  });

  it("the indicator stays on the concept just passed until continuing moves on", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    expect(s.testWalkProgress()).toEqual({ n: 1, m: 4 });

    await s.runTests();
    expect(s.state.passed).toBe(true);
    // still looking at the first concept's result, so still "1 of 4"
    expect(s.testWalkProgress()).toEqual({ n: 1, m: 4 });

    s.continueAfter();
    expect(s.testWalkProgress()).toEqual({ n: 2, m: 4 });
  });

  it("walk-done once the whole chain has passed, with the tally to show for it", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    const order: string[] = [];
    for (let i = 0; i < 10; i++) {
      order.push(s.state.conceptId!);
      await s.runTests();
      expect(s.state.passed).toBe(true);
      const target = s.continueTarget();
      if (target.kind === "walk-done") {
        expect(target.trackId).toBe("js");
        // every concept the walk served passed, and none used a hint
        expect(target.tested).toBe(order.length);
        expect(target.clean).toBe(order.length);
        s.continueAfter();
        break;
      }
      expect(target.kind).toBe("cold-next");
      s.continueAfter();
    }

    expect(order).toEqual([
      "closures",
      "this",
      "arrays",
      "promises",
      "coercion",
      "tdz",
      "js-checkpoint",
    ]);
    // the outcome bar was the completion state; continuing off it lands back
    // on the track page the walk started from
    expect(s.state.view).toBe("track");
    expect(s.state.trackId).toBe("js");
    expect(s.nextColdTarget("js")).toBeNull();
  });

  it("a hint during the walk still chains, but stays out of the clean tally", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    s.revealHint(1);
    await s.runTests();

    const target = s.continueTarget();
    expect(target.kind).toBe("cold-next");
    // walk it to done to read the tally back
    let cursor = target;
    while (cursor.kind === "cold-next") {
      s.continueAfter();
      await s.runTests();
      cursor = s.continueTarget();
    }
    expect(cursor.kind).toBe("walk-done");
    if (cursor.kind === "walk-done") {
      expect(cursor.tested).toBe(7);
      expect(cursor.clean).toBe(6); // every pass but the hinted first one
    }
  });
});

describe("a walk left active interferes with nothing else", () => {
  // vNext 1: variants[0] is a predict everywhere in this registry, which the
  // fake sandbox's one generic passing result would not honestly grade
  // (store-session.test.ts's continueAfter block documents the same choice).
  const review = (over: Partial<MemoryState> = {}) => seen({ vNext: 1, ...over });

  it("a due review's continue target is unaffected by a walk left mid-chain", async () => {
    seedMem({ closures: review({ dueAt: T0 - DAY }) });

    // the same review, resolved with no walk ever started — what the walk
    // must not be able to change
    const baseline = makeStore();
    started(baseline);
    baseline.startReviews();
    await baseline.runTests();
    baseline.rate(false);
    const withoutWalk = baseline.continueTarget();

    // two stores over one localStorage stub are two tabs (store-cold.test.ts
    // makes the same point) — reseed so the baseline's own review commit
    // doesn't leave `s` with nothing due
    seedMem({ closures: review({ dueAt: T0 - DAY }) });
    const s = makeStore();
    started(s);
    // start a walk and leave it hanging, mid cold challenge, unresolved
    s.openTrack("js");
    s.startTestWalk("js");
    expect(s.state.coldAttempt).toBe(true);

    s.startReviews();
    expect(s.state.mode).toBe("review");
    await s.runTests();
    expect(s.state.passed).toBe(true);
    s.rate(false);
    expect(s.state.sessionDone).toBe(true);

    // an ordinary review target — never the walk's cold-next or walk-done,
    // which only ever apply to mode "intro"
    expect(s.continueTarget()).toEqual(withoutWalk);
    expect(s.continueTarget().kind).not.toBe("cold-next");
  });

  it("walking away from a walk ends it: a later cold test in that track is just a cold test", async () => {
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    expect(s.state.conceptId).toBe("closures");
    s.goHome(); // esc, mid-walk

    // another concept in the same track, tested cold from its own lesson
    // some time later
    s.openLesson("arrays");
    s.startCold();
    await s.runTests();
    expect(s.state.passed).toBe(true);

    expect(s.testWalkProgress()).toBeNull();
    expect(s.continueTarget()).toEqual({ kind: "done" });
  });

  it("the header's review queue ends a walk it interrupts", async () => {
    seedMem({ closures: review({ dueAt: T0 - DAY }) });
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    expect(s.state.coldAttempt).toBe(true);

    // "Reviews due" is in the header, on screen mid-walk; it is a new task,
    // not a step of the walk, so nothing of the walk may outlive it
    s.startReviews();
    s.giveUp();
    s.continueAfter();
    s.startSession();
    expect(s.testWalkProgress()).toBeNull();
  });

  it("a practice run ends a walk the same way leaving does", () => {
    seedMem({ closures: review({ dueAt: T0 + 9 * DAY }) });
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");
    s.practiceRun("closures");
    expect(s.state.mode).toBe("practice");
    s.startCold();
    expect(s.testWalkProgress()).toBeNull();
  });

  it("a bounded catch-up session is unaffected by a walk left mid-chain", () => {
    seedMem({ closures: review({ dueAt: T0 - DAY }) });
    const s = makeStore();
    started(s);
    s.openTrack("js");
    s.startTestWalk("js");

    s.setSessionBound(5);
    s.startSession();
    expect(s.state.mode).toBe("review");
    s.giveUp();
    expect(s.state.sessionDone).toBe(true);
    expect(s.continueTarget().kind).not.toBe("bounded-done");
    expect(s.continueTarget().kind).not.toBe("cold-next");
  });

  it("a catch-up session's spent cap does not cut short a review started later on its own", () => {
    const ids = [
      "closures",
      "this",
      "arrays",
      "promises",
      "coercion",
      "tdz",
      "js-checkpoint",
    ];
    seedMem(Object.fromEntries(ids.map((id) => [id, review({ dueAt: T0 - DAY })])));
    const s = makeStore();
    started(s);

    s.setSessionBound(5);
    s.startSession();
    for (let i = 0; i < 5; i++) {
      s.giveUp();
      if (i < 4) s.continueAfter();
    }
    expect(s.continueTarget().kind).toBe("bounded-done");
    s.continueAfter(); // home, two reviews still due

    const left = s.dueList();
    expect(left).toHaveLength(2);
    s.reviewNow(left[0].id);
    s.giveUp();
    expect(s.continueTarget()).toEqual({ kind: "review", due: 1 });
  });
});
