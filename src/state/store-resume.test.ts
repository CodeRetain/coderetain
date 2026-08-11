import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

// The hole this closes: a normal review's pass commits nothing until the
// hard/easy rating, so a reload in that window used to lose the review
// outright while the passing draft survived to be handed back on the item's
// next rotation. These drive the fix through the store's public surface,
// with a second Store instance standing in for the reload — same stubbed
// localStorage, a fresh instance, `init()` again — the same pattern
// store-drafts.test.ts uses for "survives a reload".

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

// v3 (FSRS) shape: difficulty on the 1-10 scale, lastReview present.
const baseMem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 5,
  dueAt: T0 - DAY / 2, // half a day overdue when the session starts
  lastReview: T0 - DAY / 2 - 10 * DAY,
  reps: 3,
  lapses: 0,
  vNext: 0,
  ...over,
});

let map: Map<string, string>;
let queue: boolean[];

function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({
      results: [{ name: "t", pass: queue.length ? queue.shift()! : true }],
    }),
    probe: async () => true,
  }));
}

function seed(id: string, m: MemoryState) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 3,
      mem: { [id]: m },
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
    }),
  );
}

function diskSnapshot(): { mem: Record<string, MemoryState>; openItem?: unknown } {
  return JSON.parse(map.get(STORAGE_KEY)!) as {
    mem: Record<string, MemoryState>;
    openItem?: unknown;
  };
}

function logRecords(): ReviewRecord[] {
  const raw = map.get(LOG_KEY);
  return raw ? (JSON.parse(raw).records as ReviewRecord[]) : [];
}

// a concept whose first two variants are editor items, so the fake sandbox's
// generic pass/fail results grade them
const conceptOf = (s: Store) =>
  s.concepts.find(
    (x) => x.variants[0].kind !== "predict" && x.variants[1].kind !== "predict",
  )!;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  queue = [];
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

describe("a passed-but-unrated review survives a reload", () => {
  it("commits nothing until the reload, then the rating commits exactly once", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(true);
    await s.runTests();
    expect(s.state.passed).toBe(true);
    expect(s.state.sessionDone).toBe(false); // still waiting on the rating

    // the bug this closes: nothing has moved yet, on purpose
    expect(diskSnapshot().mem[c.id]).toEqual(baseMem());
    expect(logRecords()).toHaveLength(0);
    expect(diskSnapshot().openItem).toMatchObject({
      conceptId: c.id,
      mode: "review",
      passed: true,
    });

    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id);

    // resumed straight onto the rate prompt, no rerun required
    expect(reloaded.state.view).toBe("challenge");
    expect(reloaded.state.passed).toBe(true);
    expect(reloaded.state.sessionDone).toBe(false);
    expect(reloaded.state.results).toBeNull();
    expect(reloaded.state.outcome).toBeNull();

    reloaded.rate(true);

    expect(reloaded.state.sessionDone).toBe(true);
    expect(reloaded.state.outcome?.kind).toBe("reviewPass");
    expect(reloaded.state.mem[c.id].reps).toBe(baseMem().reps + 1); // one mem advance

    const rec = logRecords();
    expect(rec).toHaveLength(1); // one ReviewRecord, not zero and not two
    expect(rec[0]).toMatchObject({
      conceptId: c.id,
      firstAttemptResult: "pass",
      attempts: 1,
      rating: "easy",
    });
  });

  it("re-entering the same item before rating does not duplicate anything", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(true);
    await s.runTests();

    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id); // first restore
    reloaded.reviewNow(c.id); // entering it again before ever rating it

    expect(reloaded.state.passed).toBe(true);
    expect(reloaded.state.sessionDone).toBe(false);

    reloaded.rate(true);

    expect(logRecords()).toHaveLength(1);
    expect(reloaded.state.mem[c.id].reps).toBe(baseMem().reps + 1);
  });

  it("a hint revealed before the pass still counts against the rating after a reload", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    s.revealHint(1);
    queue.push(true);
    await s.runTests();
    expect(s.state.passed).toBe(true);
    expect(s.reviewCapped()).toBe(true); // assisted: capped from the moment it passed

    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id);

    expect(reloaded.state.hintTier).toBe(1);
    expect(reloaded.reviewCapped()).toBe(true); // the assist survived the reload

    reloaded.rate(true);

    const rec = logRecords();
    expect(rec).toHaveLength(1);
    expect(rec[0]).toMatchObject({ firstAttemptResult: "pass", attempts: 1 });
    expect(rec[0].assistanceLevel).not.toBe("none"); // frozen at pass, not reset by the reload
  });

  it("attempts and firstResult accumulate across a mid-item reload, and prevDueAt is what entry captured, not what is on disk by the time it's rated", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(false); // first attempt fails
    await s.runTests();
    expect(s.state.passed).toBe(false);

    // Something moves this concept's due date without touching reps/vNext —
    // an artificial probe that isolates prevDueAt (captured once, at entry)
    // from what a freshly recomputed one would read off disk right now.
    const disk = diskSnapshot();
    disk.mem[c.id] = { ...disk.mem[c.id], dueAt: baseMem().dueAt! + 3 * DAY };
    map.set(STORAGE_KEY, JSON.stringify(disk));

    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id);

    queue.push(true); // pass on the second attempt, after the reload
    await reloaded.runTests();
    expect(reloaded.state.passed).toBe(true);
    reloaded.rate(true);

    const rec = logRecords();
    expect(rec).toHaveLength(1);
    expect(rec[0]).toMatchObject({ firstAttemptResult: "fail", attempts: 2 });
    expect(rec[0].actualDelayDays).toBeCloseTo((T0 - baseMem().dueAt!) / DAY, 5);
  });

  it("a record superseded by another tab's grade is discarded, and its passing draft with it", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    const item = c.variants[0];
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(item), "the whole passing answer");

    queue.push(true);
    await s.runTests();
    expect(s.state.passed).toBe(true);
    s.flushPendingSaves();

    // another tab grades the same revision first — reps/vNext move, which is
    // what makes this session's own record stale
    const disk = diskSnapshot();
    disk.mem[c.id] = baseMem({ reps: 4, vNext: 1, stability: 27, dueAt: T0 + 27 * DAY });
    map.set(STORAGE_KEY, JSON.stringify(disk));

    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id);

    expect(reloaded.state.passed).toBe(false); // discarded, not resumed
    expect(reloaded.draftFor(item)).toBe((item as { stub: string }).stub); // draft dropped
    expect(logRecords()).toHaveLength(0); // neither session ever got rated
  });

  it("walking away from a pass it never rated takes the draft with it", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    const item = c.variants[0];
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(item), "the whole passing answer");

    queue.push(true);
    await s.runTests();
    expect(s.state.passed).toBe(true);

    // a deliberate exit, not the interruption the record exists for: the
    // review is genuinely lost, but the solution must not outlive it
    s.goHome();

    expect(s.openRecord()).toBeNull();
    expect(s.draftFor(item)).toBe((item as { stub: string }).stub);

    // so the item's next rotation measures recall, not the leftover answer
    const reloaded = makeStore();
    reloaded.init();
    reloaded.reviewNow(c.id);
    expect(reloaded.state.passed).toBe(false);
    expect(reloaded.draftFor(item)).toBe((item as { stub: string }).stub);
    expect(logRecords()).toHaveLength(0);
  });
});

describe("the resume affordance", () => {
  it("offers the open record, and resuming it re-enters exactly as a direct re-entry would", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    s.revealHint(1);
    queue.push(true);
    await s.runTests();

    expect(s.openRecord()).toMatchObject({
      conceptId: c.id,
      mode: "review",
      passed: true,
    });

    s.resumeOpenItem();

    expect(s.state.view).toBe("challenge");
    expect(s.state.conceptId).toBe(c.id);
    expect(s.state.passed).toBe(true);
    expect(s.state.hintTier).toBe(1);
    expect(s.reviewCapped()).toBe(true);
  });

  it("dismissing an open record discards it and, if it had passed, its draft too", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    const item = c.variants[0];
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(item), "the whole passing answer");
    queue.push(true);
    await s.runTests();
    expect(s.openRecord()).not.toBeNull();

    s.dismissOpenItem();

    expect(s.openRecord()).toBeNull();
    expect(s.draftFor(item)).toBe((item as { stub: string }).stub);

    // the dismissal itself must reach disk without any other action forcing it
    expect(diskSnapshot().openItem).toBeUndefined();
    expect(logRecords()).toHaveLength(0); // dismissing is not rating
  });

  it("has nothing to offer once the review has been rated", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    queue.push(true);
    await s.runTests();
    s.rate(true);

    expect(s.openRecord()).toBeNull();
  });

  it("leaving an unrated review before rating it discards the offer to resume it", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    queue.push(true);
    await s.runTests();
    expect(s.openRecord()).not.toBeNull();

    s.goHome();

    expect(s.openRecord()).toBeNull();
    // a fresh entry afterwards starts over rather than resuming what was left
    s.reviewNow(c.id);
    expect(s.state.passed).toBe(false);
  });

  it("entering a different item discards the one left open, without touching its draft", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    const other = s.concepts.find(
      (x) => x.id !== c.id && x.variants[0].kind !== "predict",
    )!;
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);
    queue.push(false); // left mid-attempt, not passed — nothing to drop
    await s.runTests();
    expect(s.openRecord()).toMatchObject({ conceptId: c.id });

    s.reviewNow(other.id);

    expect(s.openRecord()).toMatchObject({ conceptId: other.id });
    // re-entering the abandoned concept later starts fresh, not mid-attempt
    s.reviewNow(c.id);
    expect(s.state.passed).toBe(false);
  });
});
