import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { LOG_KEY, STORAGE_KEY, load } from "./persistence";
import { DAY } from "../engine/scheduler";
import { conceptById } from "../content/concepts";
import type { MemoryState, ReviewRecord } from "../types";

// "Practice again" used to reopen the lesson, which replayed the intro
// challenge the learner had already solved. What these pin down is the two
// halves of the fix: it serves an item they have not just done, and it cannot
// touch the schedule while doing it.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();
const CONCEPT = "closures";

const seen = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 4,
  difficulty: 3.7,
  dueAt: T0 + 4 * DAY,
  lastReview: T0,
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
      v: 4,
      mem,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
      focusTrackId: null,
    }),
  );
}

function seedLog(records: ReviewRecord[]) {
  map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "seed", records }));
}

const reviewOf = (variantId: string, ts: number): ReviewRecord => ({
  ts,
  conceptId: CONCEPT,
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

/** The item key a practice run is currently showing. */
function shown(s: Store): string {
  const it = s.item();
  expect(it, "a practice run should have an item").toBeTruthy();
  return it!.key;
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

describe("which item a practice run serves", () => {
  it("never the intro the learner already passed, while a variant is unseen", () => {
    seedMem({ [CONCEPT]: seen() });
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);

    const c = conceptById(CONCEPT)!;
    expect(s.state.mode).toBe("practice");
    expect(shown(s)).not.toBe(c.intro.key);
    expect(shown(s)).toBe(c.variants[0].key);
  });

  it("rotates rather than handing back what it just showed", () => {
    seedMem({ [CONCEPT]: seen() });
    const s = makeStore();
    s.init();
    const c = conceptById(CONCEPT)!;

    const served: string[] = [];
    for (let i = 0; i < c.variants.length; i++) {
      vi.setSystemTime(T0 + i * 60_000);
      s.practiceRun(CONCEPT);
      served.push(shown(s));
    }
    expect(served).toEqual(c.variants.map((v) => v.key));
    expect(new Set(served).size).toBe(served.length);
  });

  it("comes round to the intro only once everything else has been seen", () => {
    seedMem({ [CONCEPT]: seen() });
    const s = makeStore();
    s.init();
    const c = conceptById(CONCEPT)!;

    for (let i = 0; i < c.variants.length; i++) {
      vi.setSystemTime(T0 + i * 60_000);
      s.practiceRun(CONCEPT);
    }
    vi.setSystemTime(T0 + 10 * 60_000);
    s.practiceRun(CONCEPT);
    expect(shown(s)).toBe(c.intro.key);
  });

  it("counts a variant the learner met in a review as already seen", () => {
    const c = conceptById(CONCEPT)!;
    seedMem({ [CONCEPT]: seen() });
    // every variant but the last has been reviewed, so that one is the only
    // thing in the pool nobody has looked at
    seedLog(c.variants.slice(0, -1).map((v, i) => reviewOf(v.key, T0 - (i + 1) * DAY)));
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);
    expect(shown(s)).toBe(c.variants[c.variants.length - 1].key);
  });

  it("survives a reload: the rotation does not restart at the same item", () => {
    seedMem({ [CONCEPT]: seen() });
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);
    const first = shown(s);

    vi.setSystemTime(T0 + 60_000);
    const reopened = makeStore();
    reopened.init();
    reopened.practiceRun(CONCEPT);
    expect(shown(reopened)).not.toBe(first);
  });

  it("does nothing for a concept that isn't in the registry", () => {
    const s = makeStore();
    s.init();
    s.practiceRun("not-a-concept");
    expect(s.state.view).toBe("home");
  });
});

describe("what a practice run may not touch", () => {
  // variants[0] is a predict everywhere, which the fake sandbox's one generic
  // passing test would not honestly grade; variants[1] is an editor item. A
  // seeded review of the first pushes the rotation onto the second.
  const seedOntoEditorItem = () =>
    seedLog([reviewOf(conceptById(CONCEPT)!.variants[0].key, T0 - DAY)]);

  it("leaves memory, due date and streak exactly where they were", async () => {
    const before = seen();
    seedMem({ [CONCEPT]: before });
    seedOntoEditorItem();
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);
    expect(shown(s)).toBe(conceptById(CONCEPT)!.variants[1].key);
    await s.runTests();

    expect(s.state.passed).toBe(true);
    expect(s.state.sessionDone).toBe(true);
    expect(s.state.mem[CONCEPT]).toEqual(before);
    expect(s.state.streak).toEqual({ count: 0, last: null });
    expect(load()!.mem[CONCEPT].dueAt).toBe(before.dueAt);
  });

  it("writes no line to the review log", async () => {
    seedMem({ [CONCEPT]: seen() });
    seedOntoEditorItem();
    const before = (JSON.parse(map.get(LOG_KEY)!) as { records: ReviewRecord[] }).records;
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);
    await s.runTests();

    const log = JSON.parse(map.get(LOG_KEY)!) as { records: ReviewRecord[] };
    expect(log.records).toEqual(before);
  });

  it("says the schedule is unchanged, and offers no rating", async () => {
    seedMem({ [CONCEPT]: seen() });
    seedOntoEditorItem();
    const s = makeStore();
    s.init();
    s.practiceRun(CONCEPT);
    await s.runTests();

    expect(s.state.outcome?.kind).toBe("practice");
    expect(s.state.outcome?.detail).toContain("schedule unchanged");
    // rating exists to feed the scheduler, and there is nothing to feed
    s.rate(true);
    expect(s.state.mem[CONCEPT].reps).toBe(2);
  });

  it("cannot clobber a review that is already open", () => {
    seedMem({ [CONCEPT]: seen({ dueAt: T0 - DAY }) });
    const s = makeStore();
    s.init();
    s.startReviews();
    expect(s.state.mode).toBe("review");

    // entering any item withdraws the run in flight, the same guard every
    // other navigation gets
    s.practiceRun(CONCEPT);
    expect(s.state.mode).toBe("practice");
    expect(s.state.results).toBeNull();
    expect(s.state.running).toBe(false);
  });
});
