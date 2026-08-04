import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

// Full review sessions driven through the store's public surface, with the
// sandbox faked and localStorage shimmed. This is where the review-gaming
// fixes are pinned down end to end: what the learner clicks is exactly what
// the tests click.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

// v3 (FSRS) shape: difficulty on the 1-10 scale, lastReview present. Schema
// migration from v1/v2 has its own coverage in persistence.test.ts.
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
let failWrites: boolean;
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

function logRecords(): ReviewRecord[] {
  const raw = map.get(LOG_KEY);
  return raw ? (JSON.parse(raw).records as ReviewRecord[]) : [];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  failWrites = false;
  queue = [];
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      if (failWrites) throw new Error("QuotaExceededError");
      map.set(k, String(v));
    },
    removeItem: (k: string) => void map.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("assistance-aware review scheduling", () => {
  // a concept whose first two variants are editor items, so the fake sandbox's
  // generic pass/fail results grade them
  const conceptOf = (s: Store) =>
    s.concepts.find(
      (x) => x.variants[0].kind !== "predict" && x.variants[1].kind !== "predict",
    )!;

  it("fail, reveal everything, paste, pass, 'felt easy' still gets the short relearn interval", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(false, false);
    await s.runTests();
    await s.runTests();
    s.revealHint(1);
    s.revealHint(2);
    s.revealHint(3); // full solution on screen
    queue.push(true);
    await s.runTests();
    expect(s.state.passed).toBe(true);
    expect(s.reviewCapped()).toBe(true);

    s.rate(true); // "felt easy" after reading the answer
    const m = s.state.mem[c.id];
    expect(m.dueAt).toBe(T0 + DAY); // NOT the multi-week easy interval
    expect(m.stability).toBeLessThan(10); // scheduled as a lapse
    expect(m.lapses).toBe(1);
    expect(s.state.outcome?.kind).toBe("relearned");

    const rec = logRecords();
    expect(rec).toHaveLength(1);
    expect(rec[0]).toMatchObject({
      conceptId: c.id,
      variantId: c.variants[0].key,
      firstAttemptResult: "fail",
      attempts: 3,
      assistanceLevel: "solution_revealed",
      rating: "easy",
      scheduledIntervalDays: 1,
      actualDelayDays: 0.5,
      ts: T0,
    });
  });

  it("revealing the solution before the first run is caught even on a first-try pass", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    s.revealHint(1);
    s.revealHint(2);
    s.revealHint(3);
    queue.push(true);
    await s.runTests();
    s.rate(true);

    const m = s.state.mem[c.id];
    expect(m.dueAt).toBe(T0 + DAY);
    expect(m.stability).toBeLessThan(10);
    expect(logRecords()[0]).toMatchObject({
      firstAttemptResult: "pass",
      attempts: 1,
      assistanceLevel: "solution_revealed",
    });
  });

  it("an unassisted first-try pass rated easy keeps the full growth interval", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(true);
    await s.runTests();
    expect(s.reviewCapped()).toBe(false);
    s.rate(true);

    const m = s.state.mem[c.id];
    // Grows well past the 10d it came in at, and the interval is that stability
    // rounded to whole days — the exact figure is FSRS's to decide and is
    // pinned against the reference in engine/fsrs-oracle.test.ts, not here.
    expect(m.stability).toBeGreaterThan(20);
    expect(m.dueAt).toBe(T0 + Math.round(m.stability) * DAY);
    expect(s.state.outcome?.kind).toBe("reviewPass");
    expect(s.state.streak.count).toBe(1);
    expect(logRecords()[0]).toMatchObject({
      firstAttemptResult: "pass",
      attempts: 1,
      assistanceLevel: "none",
      rating: "easy",
      scheduledIntervalDays: Math.round(m.stability),
    });
  });

  it("post-pass curiosity reveals don't downgrade the credit", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(true);
    await s.runTests();
    s.revealHint(1); // peeking after the pass, before rating
    expect(s.reviewCapped()).toBe(false);
    s.rate(false);
    expect(s.state.mem[c.id].stability).toBeGreaterThan(20); // full unaided growth
    expect(logRecords()[0]).toMatchObject({ assistanceLevel: "none", rating: "hard" });
  });

  it("mark lapsed puts the item in relearn until a corrective completion", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem());
    s.init();
    s.reviewNow(c.id);

    queue.push(false);
    await s.runTests();
    s.giveUp();

    let m = s.state.mem[c.id];
    expect(m).toMatchObject({ relearn: true, lapses: 1, dueAt: T0 + DAY });
    expect(m.stability).toBeLessThan(10); // shortened, not reset
    expect(m.stability).toBeGreaterThan(0);
    expect(s.state.outcome?.kind).toBe("lapsed");

    // next day: the corrective review commits at pass time, no rating asked
    s.advance(1);
    s.reviewNow(c.id);
    queue.push(true);
    await s.runTests();
    expect(s.state.sessionDone).toBe(true); // no RateBar step
    expect(s.state.outcome?.kind).toBe("corrective");
    m = s.state.mem[c.id];
    expect(m.relearn).toBe(false);
    // rides the shortened stability rather than jumping back to the old interval
    expect(m.dueAt).toBe(T0 + DAY + Math.round(m.stability) * DAY);
    expect(m.dueAt).toBeLessThan(T0 + DAY + 10 * DAY);

    s.rate(true); // rating after the fact must change nothing
    expect(s.state.mem[c.id]).toEqual(m);

    const rec = logRecords();
    expect(rec).toHaveLength(2);
    expect(rec[0]).toMatchObject({
      firstAttemptResult: "fail",
      attempts: 1,
      rating: null,
    });
    expect(rec[1]).toMatchObject({
      firstAttemptResult: "pass",
      attempts: 1,
      rating: null,
    });
    expect(rec[1].variantId).toBe(c.variants[1].key); // lapse rotated the variant
  });

  it("revealing the solution during a corrective review keeps the item in relearn", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id, baseMem({ relearn: true, stability: 4, dueAt: T0 }));
    s.init();
    s.reviewNow(c.id);

    s.revealHint(1);
    s.revealHint(2);
    s.revealHint(3);
    queue.push(true);
    await s.runTests();

    const m = s.state.mem[c.id];
    expect(m.relearn).toBe(true);
    expect(m.dueAt).toBe(T0 + DAY);
    expect(s.state.outcome?.kind).toBe("relearn");
  });
});

describe("draft persistence", () => {
  it("debounces the write about a second after the last keystroke", () => {
    const s = makeStore();
    s.init();
    s.setDraft("closures.intro", "const a = 1;");
    vi.advanceTimersByTime(500);
    s.setDraft("closures.intro", "const a = 12;");
    vi.advanceTimersByTime(999);
    expect(map.get(STORAGE_KEY)).toBeUndefined(); // still pending
    vi.advanceTimersByTime(1);
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts["closures.intro"]).toBe(
      "const a = 12;",
    );
  });

  it("flushPendingSaves writes immediately (the pagehide path)", () => {
    const s = makeStore();
    s.init();
    s.setDraft("closures.intro", "half-typed");
    s.flushPendingSaves();
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts["closures.intro"]).toBe("half-typed");
    // nothing pending → flushing again is a no-op, not a redundant write
    map.delete(STORAGE_KEY);
    s.flushPendingSaves();
    expect(map.get(STORAGE_KEY)).toBeUndefined();
  });
});

describe("storage failure surfacing", () => {
  it("flags a failed save, mutes after dismissal, recovers on success", () => {
    const s = makeStore();
    s.init();
    expect(s.state.storageError).toBe(false);

    failWrites = true;
    s.setDraft("k", "x");
    vi.advanceTimersByTime(1000);
    expect(s.state.storageError).toBe(true);

    s.dismissStorageError();
    expect(s.state.storageError).toBe(false);
    s.setDraft("k", "y");
    vi.advanceTimersByTime(1000);
    expect(s.state.storageError).toBe(false); // muted until something succeeds

    failWrites = false;
    s.setDraft("k", "z");
    vi.advanceTimersByTime(1000);
    expect(s.state.storageError).toBe(false);

    failWrites = true;
    s.setDraft("k", "w");
    vi.advanceTimersByTime(1000);
    expect(s.state.storageError).toBe(true); // a fresh failure warns again
  });
});
