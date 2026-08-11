import { describe, it, expect } from "vitest";
import {
  applyBound,
  offersBoundChooser,
  planSession,
  recommendedNext,
  sessionLength,
  type DailySession,
} from "./session";
import { DAY, defaultMemory } from "./scheduler";
import { SYLLABUS_ORDER, trackConcepts } from "../content/concepts";
import type { Concept, ConceptMeta, MemoryState, TrackId } from "../types";

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const meta = (prerequisites: string[]): ConceptMeta => ({
  prerequisites,
  objectives: ["o"],
  difficulty: "foundational",
  runtime: "worker-js",
  tags: ["t"],
});

const concept = (id: string, prerequisites: string[], track: TrackId = "js"): Concept =>
  ({ id, num: id, track, title: id.toUpperCase(), meta: meta(prerequisites) }) as Concept;

const seen = (over: Partial<MemoryState> = {}): MemoryState => ({
  ...defaultMemory(),
  reps: 2,
  stability: 4,
  dueAt: T0 + 4 * DAY,
  ...over,
});
const dueSince = (days: number): MemoryState => seen({ dueAt: T0 - days * DAY });

// js: a → b → c; react: r1 → r2
const CURRICULUM = [
  concept("a", []),
  concept("b", ["a"]),
  concept("c", ["b"]),
  concept("r1", [], "react"),
  concept("r2", ["r1"], "react"),
];

describe("recommendedNext", () => {
  it("first run: the first unlocked concept in curriculum order", () => {
    expect(recommendedNext(CURRICULUM, {})?.id).toBe("a");
  });

  it("never recommends a concept whose prerequisites are unmet", () => {
    // every root is finished, so only the gated concepts remain
    const mem = { a: seen(), r1: seen() };
    expect(recommendedNext(CURRICULUM, mem)?.id).toBe("b");
    // c stays out of reach until b is done, even though it is the only js
    // concept left once b is taken
    expect(recommendedNext(CURRICULUM, { ...mem, b: seen() })?.id).toBe("c");
  });

  it("prefers a track the learner has already started over curriculum order", () => {
    // only react has been touched: r2 wins over the untouched js root 'a'
    expect(recommendedNext(CURRICULUM, { r1: seen() })?.id).toBe("r2");
  });

  it("returns null when everything reachable is already started", () => {
    const mem = { a: seen(), b: seen(), c: seen(), r1: seen(), r2: seen() };
    expect(recommendedNext(CURRICULUM, mem)).toBeNull();
  });

  it("returns null rather than a locked concept when nothing is reachable", () => {
    // content tests forbid a cycle, so this is the defensive case: every new
    // concept is gated, and the answer is "none" instead of a bad suggestion
    const cycle = [concept("p", ["q"]), concept("q", ["p"])];
    expect(recommendedNext(cycle, {})).toBeNull();
  });

  it("a focus track outranks a started one", () => {
    // js is the started track, so without a focus it would win; naming react
    // moves the answer, which is the whole point of saying it out loud
    expect(recommendedNext(CURRICULUM, { a: seen() })?.id).toBe("b");
    expect(recommendedNext(CURRICULUM, { a: seen() }, "react")?.id).toBe("r1");
  });

  it("an unmet prerequisite still disqualifies inside the focus track", () => {
    // r2 is gated on r1, so focusing react cannot promote it past its own gate
    expect(recommendedNext(CURRICULUM, { a: seen(), b: seen() }, "react")?.id).toBe("r1");
  });
});

describe("planSession", () => {
  it("first run: no history, no reviews, one new concept to start on", () => {
    const plan = planSession(CURRICULUM, {}, T0);
    expect(plan.kind).toBe("first-run");
    expect(plan.due).toEqual([]);
    expect(plan.newConcept?.id).toBe("a");
    expect(plan.nextDueAt).toBeNull();
    expect(sessionLength(plan)).toBe(1);
  });

  it("due reviews come first, most overdue first, then exactly one new concept", () => {
    const mem = { a: dueSince(1), r1: dueSince(3) };
    const plan = planSession(CURRICULUM, mem, T0);
    expect(plan.kind).toBe("reviews-and-new");
    expect(plan.due.map((c) => c.id)).toEqual(["r1", "a"]); // soonest dueAt first
    expect(plan.newConcept?.id).toBe("b");
    expect(sessionLength(plan)).toBe(3);
  });

  it("only ever one new concept, however many are unlocked", () => {
    const plan = planSession(CURRICULUM, { a: dueSince(1) }, T0);
    // b and r1 are both unlocked; the session still ends on a single concept
    expect(plan.newConcept?.id).toBe("b");
    expect(sessionLength(plan)).toBe(plan.due.length + 1);
  });

  it("reviews-only: everything reachable is started, so the session is the queue", () => {
    const mem = { a: dueSince(1), b: seen(), c: seen(), r1: seen(), r2: seen() };
    const plan = planSession(CURRICULUM, mem, T0);
    expect(plan.kind).toBe("reviews-only");
    expect(plan.newConcept).toBeNull();
    expect(plan.lockedCount).toBe(0);
  });

  it("counts the new concepts a prerequisite is holding back", () => {
    const gated = [concept("a", []), concept("b", ["a"]), concept("c", ["b"])];
    // nothing done: b and c are both behind unfinished work
    expect(planSession(gated, {}, T0).lockedCount).toBe(2);
    // a done: b opens up, c is still gated
    const plan = planSession(gated, { a: dueSince(1) }, T0);
    expect(plan.kind).toBe("reviews-and-new");
    expect(plan.newConcept?.id).toBe("b");
    expect(plan.lockedCount).toBe(1);
  });

  it("new-only: nothing due today, so the session is the one new concept", () => {
    const plan = planSession(CURRICULUM, { a: seen() }, T0);
    expect(plan.kind).toBe("new-only");
    expect(plan.due).toEqual([]);
    expect(plan.newConcept?.id).toBe("b");
    expect(plan.nextDueAt).toBe(T0 + 4 * DAY);
  });

  it("caught up: nothing due, nothing new, and a date to come back on", () => {
    const mem = {
      a: seen({ dueAt: T0 + 9 * DAY }),
      b: seen(),
      c: seen(),
      r1: seen(),
      r2: seen(),
    };
    const plan = planSession(CURRICULUM, mem, T0);
    expect(plan.kind).toBe("caught-up");
    expect(plan.due).toEqual([]);
    expect(plan.newConcept).toBeNull();
    expect(plan.nextDueAt).toBe(T0 + 4 * DAY); // the soonest, not the last read
    expect(sessionLength(plan)).toBe(0);
  });

  it("a review due at this exact instant is in today's session", () => {
    const plan = planSession(CURRICULUM, { a: seen({ dueAt: T0 }) }, T0);
    expect(plan.due.map((c) => c.id)).toEqual(["a"]);
  });

  it("a concept still being learned is not counted as due before its date", () => {
    const plan = planSession(CURRICULUM, { a: seen({ dueAt: T0 + 1 }) }, T0);
    expect(plan.due).toEqual([]);
    expect(plan.kind).toBe("new-only");
  });
});

describe("offersBoundChooser", () => {
  it("stays hidden at five or fewer, offers once there are six", () => {
    expect(offersBoundChooser(0)).toBe(false);
    expect(offersBoundChooser(5)).toBe(false);
    expect(offersBoundChooser(6)).toBe(true);
  });
});

describe("applyBound", () => {
  // applyBound only reads plan.due, so a flat, prerequisite-free queue is
  // enough here — the ordering and gating semantics belong to planSession.
  const manyDue = Array.from({ length: 12 }, (_, i) => concept(`d${i}`, []));
  const planOf = (due: Concept[]): DailySession => ({
    kind: "reviews-only",
    due,
    newConcept: null,
    nextDueAt: null,
    lockedCount: 0,
  });

  it("no bound walks the whole queue and leaves nothing behind", () => {
    const b = applyBound(planOf(manyDue), null);
    expect(b.due).toEqual(manyDue);
    expect(b.remaining).toBe(0);
    expect(b.reviewsOnly).toBe(false);
  });

  it("caps the walk to a prefix, soonest-due order untouched", () => {
    const b = applyBound(planOf(manyDue), 5);
    expect(b.due.map((c) => c.id)).toEqual(["d0", "d1", "d2", "d3", "d4"]);
    expect(b.remaining).toBe(7);
  });

  it("a bound past the end of the queue caps nothing", () => {
    const short = manyDue.slice(0, 3);
    const b = applyBound(planOf(short), 10);
    expect(b.due).toEqual(short);
    expect(b.remaining).toBe(0);
  });

  it("reviews-only fires only once the queue exceeds twice the bound, not at it", () => {
    expect(applyBound(planOf(manyDue.slice(0, 10)), 5).reviewsOnly).toBe(false); // 10, exactly 2x
    expect(applyBound(planOf(manyDue.slice(0, 11)), 5).reviewsOnly).toBe(true); // 11 > 10
    expect(applyBound(planOf(manyDue), 10).reviewsOnly).toBe(false); // 12, under 2x10
  });

  it("a null bound never triggers reviews-only, however large the queue", () => {
    expect(applyBound(planOf(manyDue), null).reviewsOnly).toBe(false);
  });
});

// SYLLABUS_ORDER, not CONCEPTS: array position IS the curriculum tiebreak, so
// these only mean anything against the order the course actually teaches in.
describe("against the shipped curriculum", () => {
  it("a brand-new learner is pointed at a real, unlocked concept", () => {
    const plan = planSession(SYLLABUS_ORDER, {}, T0);
    expect(plan.kind).toBe("first-run");
    expect(plan.newConcept).not.toBeNull();
    expect(plan.newConcept!.meta.prerequisites).toEqual([]);
  });

  it("a first-run learner starts where the first track's syllabus starts", () => {
    expect(recommendedNext(SYLLABUS_ORDER, {})?.id).toBe(trackConcepts("js")[0].id);
  });

  it("finishing 'start here' recommends the lesson the track page shows next", () => {
    // The bug this file now guards: React is authored r-stale first and taught
    // r-batch first, so ranking by authoring order sent a learner who followed
    // "start here" to r-stale — three lessons further down their own syllabus.
    const react = trackConcepts("react");
    expect(react[0].id).toBe("r-batch");
    expect(recommendedNext(SYLLABUS_ORDER, { "r-batch": seen() })?.id).toBe(react[1].id);
    expect(recommendedNext(SYLLABUS_ORDER, { "r-batch": seen() })?.id).toBe("r-ref");
  });

  it("a focus track wins over the track the learner happens to have started", () => {
    const mem = { closures: seen() };
    expect(recommendedNext(SYLLABUS_ORDER, mem)?.track).toBe("js");
    const focused = recommendedNext(SYLLABUS_ORDER, mem, "ts");
    expect(focused?.track).toBe("ts");
    expect(focused?.id).toBe(trackConcepts("ts")[0].id);
  });

  it("a finished focus track falls back to the started track, not to track order", () => {
    const mem: Record<string, MemoryState> = { closures: seen() };
    for (const c of trackConcepts("ts")) mem[c.id] = seen();
    const next = recommendedNext(SYLLABUS_ORDER, mem, "ts");
    expect(next?.track).toBe("js");
    expect(next?.id).toBe(trackConcepts("js")[1].id);
  });

  it("the recommendation walks the whole curriculum without ever skipping a gate", () => {
    const mem: Record<string, MemoryState> = {};
    const visited: string[] = [];
    for (let i = 0; i < SYLLABUS_ORDER.length + 1; i++) {
      const next = recommendedNext(SYLLABUS_ORDER, mem);
      if (!next) break;
      for (const p of next.meta.prerequisites) {
        expect(mem[p]?.reps ?? 0, `${next.id} recommended before ${p}`).toBeGreaterThan(
          0,
        );
      }
      visited.push(next.id);
      mem[next.id] = seen();
    }
    expect(visited).toHaveLength(SYLLABUS_ORDER.length);
    expect(new Set(visited).size).toBe(SYLLABUS_ORDER.length);
  });

  it("a focused walk teaches that track first, in its own syllabus order", () => {
    const mem: Record<string, MemoryState> = {};
    const visited: string[] = [];
    for (let i = 0; i < SYLLABUS_ORDER.length + 1; i++) {
      const next = recommendedNext(SYLLABUS_ORDER, mem, "vue");
      if (!next) break;
      visited.push(next.id);
      mem[next.id] = seen();
    }
    const vue = trackConcepts("vue").map((c) => c.id);
    expect(visited.slice(0, vue.length)).toEqual(vue);
    expect(visited).toHaveLength(SYLLABUS_ORDER.length);
  });
});
