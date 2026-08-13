import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { CompareItem, Concept, MemoryState, ReviewRecord } from "../types";

// Compare items are the only kind graded without running anything: the answer
// is a selection, held in the item's draft slot, checked against the keyed
// option synchronously. That makes three things the store owes them, and each
// one is a way the review log could be quietly falsified if it went wrong —
// a wrong answer must not name the right one, an empty submit must not count
// as a measured attempt, and a completed item must not leave its answer
// sitting in the draft for the next rotation to hand back.

const T0 = new Date(2026, 6, 1, 12, 0, 0).getTime();

let map: Map<string, string>;

function makeStore(): Store {
  return new Store(() => ({
    // a compare item must never reach the sandbox; if one does, this fails loudly
    run: async () => {
      throw new Error("a compare item must grade locally, without the sandbox");
    },
    probe: async () => true,
  }));
}

function seed(mem: Record<string, unknown> = {}, drafts: Record<string, string> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 2,
      mem,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts,
    }),
  );
}

const dueMem = (vNext: number, over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 0.3,
  dueAt: T0 - DAY / 2,
  reps: 3,
  lapses: 0,
  vNext,
  ...over,
});

/** Started and not due — the state "practice again" serves out of. */
const seenMem = (vNext: number, over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 4,
  difficulty: 3.7,
  dueAt: T0 + 4 * DAY,
  reps: 2,
  lapses: 0,
  vNext,
  ...over,
});

/** The first concept holding a compare variant, with that variant's index. */
function compareVariant(s: Store): { c: Concept; index: number; it: CompareItem } {
  for (const c of s.concepts) {
    const index = c.variants.findIndex((v) => v.kind === "compare");
    if (index >= 0) return { c, index, it: c.variants[index] as CompareItem };
  }
  throw new Error("no compare variant in the registry");
}

const correctId = (it: CompareItem) => it.options.find((o) => o.correct)!.id;
const wrongId = (it: CompareItem) => it.options.find((o) => !o.correct)!.id;

function seedLog(records: ReviewRecord[]) {
  map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "seed", records }));
}

const reviewOf = (conceptId: string, variantId: string, ts: number): ReviewRecord => ({
  ts,
  conceptId,
  variantId,
  firstAttemptResult: "pass",
  attempts: 1,
  assistanceLevel: "none",
  rating: "easy",
  elapsedMs: 1000,
  scheduledIntervalDays: 4,
  actualDelayDays: 0,
  provenance: "verified",
});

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

describe("grading a compare item", () => {
  it("the correct claim passes, with one result and no sandbox run", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), correctId(it));
    await s.runTests();

    expect(s.state.passed).toBe(true);
    expect(s.state.results).toHaveLength(1);
    expect(s.state.results![0].pass).toBe(true);
    expect(s.state.running).toBe(false);
  });

  it("a wrong claim fails without naming the right one", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();

    expect(s.state.passed).toBe(false);
    const shown = JSON.stringify(s.state.results);
    // the retry has to be a retry, not a reading-comprehension exercise
    expect(shown).not.toContain(correctId(it));
    for (const o of it.options) {
      if (o.correct)
        expect(shown, `option text leaked: ${o.id}`).not.toContain(
          o.text.map((p) => p.s).join(""),
        );
    }
  });

  it("checking with nothing selected explains itself and is not an attempt", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    await s.runTests(); // no selection made
    expect(s.state.passed).toBe(false);
    expect(s.state.results).toHaveLength(1);
    expect(s.state.results![0].error).toMatch(/pick the claim/);

    // the empty submit must not have consumed the first-attempt measurement:
    // a correct answer now still has to grade as an unassisted first-attempt
    // pass, which is what the rating bar and the review log key off
    s.setDraft(s.draftKeyOf(it), correctId(it));
    await s.runTests();
    expect(s.state.passed).toBe(true);
    s.rate(true);

    const records = JSON.parse(map.get(LOG_KEY)!).records as ReviewRecord[];
    expect(records).toHaveLength(1);
    expect(records[0].firstAttemptResult).toBe("pass");
    expect(records[0].attempts).toBe(1);
    expect(records[0].assistanceLevel).toBe("none");
  });

  it("a wrong attempt before the right one is recorded as a failed first attempt", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();
    s.setDraft(s.draftKeyOf(it), correctId(it));
    await s.runTests();
    s.rate(false);

    const records = JSON.parse(map.get(LOG_KEY)!).records as ReviewRecord[];
    expect(records).toHaveLength(1);
    expect(records[0].firstAttemptResult).toBe("fail");
    expect(records[0].attempts).toBe(2);
    expect(records[0].variantId).toBe(it.key);
  });

  it("a completed compare drops the selection, so the next rotation can't hand it back", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), correctId(it));
    await s.runTests();
    s.rate(false);
    s.flushPendingSaves();

    expect(s.draftFor(it)).toBe("");
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts[s.draftKeyOf(it)]).toBeUndefined();
  });

  it("an unfinished selection survives, the way any unfinished work does", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();
    s.flushPendingSaves();

    const reloaded = makeStore();
    reloaded.init();
    expect(reloaded.draftFor(it)).toBe(wrongId(it));
  });

  it("a passed compare runs the whole completion flow, like any other kind", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);
    const before = s.state.mem[c.id];

    s.setDraft(s.draftKeyOf(it), correctId(it));
    await s.runTests();
    // the rating bar is the review path's gate, and it has to be reachable
    expect(s.state.outcome).toBeNull();
    s.rate(true);

    const outcome = s.state.outcome;
    expect(outcome, "a rated pass must commit an outcome").not.toBeNull();
    const after = s.state.mem[c.id];
    expect(after.reps).toBe(before.reps + 1);
    expect(after.dueAt).toBeGreaterThan(T0);
    expect(after.stability).toBeGreaterThan(before.stability);
  });
});

describe("compare items in the editor-shaped parts of the store", () => {
  it("draftFor returns empty, not a stub", () => {
    const s = makeStore();
    const { it } = compareVariant(s);
    s.init();
    expect(s.draftFor(it)).toBe("");
  });

  it("resetCode is a no-op: there is no code to reset", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    s.resetCode();

    // the selection is a draft like any other, and reset clears the slot
    // rather than writing a stub into it
    expect(s.draftFor(it)).toBe("");
  });
});

// `graded` is what the option lock and the debrief gate on (ComparePane) —
// it is true the moment a real pick is checked, pass or fail, and only an
// empty submit or a fresh entry leaves it false.
describe("the `graded` signal", () => {
  it("stays false before any check, and an empty submit does not set it", async () => {
    const s = makeStore();
    const { c, index } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    expect(s.state.graded).toBe(false);
    await s.runTests(); // nothing selected
    expect(s.state.graded).toBe(false);
  });

  it("is set by a wrong pick, exactly like a correct one", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();
    expect(s.state.passed).toBe(false);
    expect(s.state.graded).toBe(true);
  });

  it("resets wherever `passed` resets: resetCode and a fresh entry", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();
    expect(s.state.graded).toBe(true);

    s.resetCode();
    expect(s.state.graded).toBe(false);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();
    expect(s.state.graded).toBe(true);

    // leaving and coming back is a fresh serving — the item unlocks again,
    // it does not stay revealed for a later attempt
    s.goHome();
    s.reviewNow(c.id);
    expect(s.state.graded).toBe(false);
  });
});

// A locked compare item offers no retry, so a miss has to resolve some other
// way. Review already had one — "give up", offered the moment `results`
// holds a failure (ChallengeView), unaffected by any of this. Intro and
// practice never had a fail path for any kind: nothing there locks, so a
// miss just stays open for another attempt. Compare can't do that once the
// debrief is open, so a miss outside review ends the serving instead —
// schedule-neutral, the same way a practice pass already is.
describe("a locked compare miss outside review", () => {
  it("ends the serving without touching the schedule, in practice mode", async () => {
    const s = makeStore();
    const { c, it } = compareVariant(s);
    seed({ [c.id]: seenMem(0) });
    // every other item in the pool has to be "seen" already, or the rotation
    // picks one of those instead of the compare variant
    seedLog(
      c.variants
        .filter((v) => v.key !== it.key)
        .map((v, i) => reviewOf(c.id, v.key, T0 - (i + 1) * DAY)),
    );
    s.init();
    // captured post-init: the v2 seed above is rewritten in FSRS quantities on
    // load, and this asserts nothing here moved it further, not that it
    // matches the pre-migration literal
    const before = s.state.mem[c.id];
    s.practiceRun(c.id);
    expect(s.item()?.key).toBe(it.key);
    expect(s.state.mode).toBe("practice");

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();

    expect(s.state.passed).toBe(false);
    expect(s.state.graded).toBe(true);
    expect(s.state.sessionDone).toBe(true);
    expect(s.state.outcome?.kind).toBe("missed");
    expect(s.state.outcome?.detail).toContain("schedule unchanged");
    expect(s.state.mem[c.id]).toEqual(before);
    // completed either way, so the next rotation can't hand the pick back
    expect(s.draftFor(it)).toBe("");
  });

  it("does not auto-resolve in review mode — give up stays a deliberate choice", async () => {
    const s = makeStore();
    const { c, index, it } = compareVariant(s);
    seed({ [c.id]: dueMem(index) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), wrongId(it));
    await s.runTests();

    expect(s.state.graded).toBe(true);
    expect(s.state.sessionDone).toBe(false);
    expect(s.state.outcome).toBeNull();
  });
});
