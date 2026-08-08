import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  LOG_KEY,
  LOG_LIMIT,
  STORAGE_KEY,
  SCHEMA_VERSION,
  appendReview,
  clearLog,
  load,
  loadLog,
  migrateMemoryToFsrs,
  mergeSnapshots,
  parseEnvelope,
  pruneLog,
  type Snapshot,
} from "./persistence";
import { calibrationSet } from "./calibration";
import { DAY } from "../engine/scheduler";
import { statusOf } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

// Schema v3: FSRS quantities, `lastReview`, `updatedAt`, and the provenance
// stamp. The risk this file exists for is an upgrade silently eating progress —
// a learner with two years of history opens the app one morning and everything
// reads as new, or as due, or as durable when it is not.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

let map: Map<string, string>;

beforeEach(() => {
  map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
  // persistence carries a module-level shadow of this tab's own records across
  // calls; without this, one test's writes follow the next one in.
  clearLog();
  map.delete(LOG_KEY);
});

/** A v2 record as it would actually sit on disk: difficulty on the old 0-1
 * scale, no lastReview, no updatedAt. */
const v2Mem = (over: Partial<MemoryState> = {}): MemoryState =>
  ({
    stability: 10,
    difficulty: 0.3,
    dueAt: T0 + 10 * DAY,
    reps: 3,
    lapses: 0,
    vNext: 2,
    ...over,
  }) as MemoryState;

function seedV2(mem: Record<string, MemoryState>, v = 2) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v,
      mem,
      clockOffset: 0,
      streak: { count: 4, last: null },
      drafts: {},
    }),
  );
}

describe("migrating one memory record to FSRS", () => {
  it("rescales difficulty from 0-1 onto FSRS's 1-10", () => {
    expect(migrateMemoryToFsrs(v2Mem({ difficulty: 0 })).difficulty).toBe(1);
    expect(migrateMemoryToFsrs(v2Mem({ difficulty: 1 })).difficulty).toBe(10);
    expect(migrateMemoryToFsrs(v2Mem({ difficulty: 0.3 })).difficulty).toBeCloseTo(
      3.7,
      6,
    );
  });

  it("preserves the ordering between concepts, which is what the old scale meant", () => {
    const easy = migrateMemoryToFsrs(v2Mem({ difficulty: 0.3 }));
    const mid = migrateMemoryToFsrs(v2Mem({ difficulty: 0.6 }));
    const hard = migrateMemoryToFsrs(v2Mem({ difficulty: 0.9 }));
    expect(easy.difficulty).toBeLessThan(mid.difficulty);
    expect(mid.difficulty).toBeLessThan(hard.difficulty);
  });

  it("carries stability across unchanged — both models count days", () => {
    expect(migrateMemoryToFsrs(v2Mem({ stability: 37.5 })).stability).toBe(37.5);
  });

  it("reconstructs lastReview exactly from dueAt and stability", () => {
    // v2 always set dueAt = reviewTime + stability days, so this is not an
    // estimate — it inverts the rule that wrote the record.
    const m = migrateMemoryToFsrs(v2Mem({ stability: 10, dueAt: T0 + 10 * DAY }));
    expect(m.lastReview).toBe(T0);
  });

  it("leaves a never-reviewed concept as the zero sentinel, not a 1-day memory", () => {
    // v2's defaults were stability 1 / difficulty 0.3 even before the first
    // review. Migrating those literally would invent a memory that never
    // existed and put the concept on a schedule.
    const fresh = migrateMemoryToFsrs(v2Mem({ reps: 0, dueAt: null, stability: 1 }));
    expect(fresh).toMatchObject({ stability: 0, difficulty: 0, lastReview: null });
    expect(statusOf(fresh, T0)).toBe("new");
  });

  it("survives a record with no dueAt", () => {
    expect(migrateMemoryToFsrs(v2Mem({ dueAt: null })).lastReview).toBe(null);
  });

  it("clamps a corrupt stability into the valid FSRS range", () => {
    expect(migrateMemoryToFsrs(v2Mem({ stability: -5 })).stability).toBeGreaterThan(0);
    expect(migrateMemoryToFsrs(v2Mem({ stability: 1e9 })).stability).toBeLessThanOrEqual(
      36_500,
    );
  });
});

describe("loading an older snapshot", () => {
  it("migrates a v2 snapshot on load", () => {
    seedV2({ a: v2Mem() });
    const s = load()!;
    expect(s.mem.a.difficulty).toBeCloseTo(3.7, 6);
    expect(s.mem.a.lastReview).toBe(T0);
  });

  it("migrates a v1 snapshot too, and still fixes the UTC streak", () => {
    seedV2({ a: v2Mem() }, 1);
    const s = load()!;
    expect(s.mem.a.difficulty).toBeCloseTo(3.7, 6);
    expect(s.streak.count).toBe(4);
  });

  it("leaves a v3 snapshot alone", () => {
    const already: MemoryState = {
      stability: 12,
      difficulty: 6.5,
      dueAt: T0,
      lastReview: T0 - 12 * DAY,
      reps: 5,
      lapses: 1,
      vNext: 3,
      updatedAt: T0 - 12 * DAY,
    };
    seedV2({ a: already }, 3);
    expect(load()!.mem.a).toEqual(already);
  });

  it("does not move a concept's due date", () => {
    // The single most visible way a migration can betray someone: everything
    // they had scheduled arrives at once, or vanishes for a month.
    const due = T0 + 17 * DAY;
    seedV2({ a: v2Mem({ dueAt: due, stability: 17 }) });
    expect(load()!.mem.a.dueAt).toBe(due);
  });

  it("keeps a durable concept durable across the upgrade", () => {
    seedV2({ a: v2Mem({ stability: 40, reps: 9, dueAt: T0 + 40 * DAY }) });
    const migrated = load()!.mem.a;
    expect(statusOf(migrated, T0)).toBe("durable");
  });
});

describe("importing a backup", () => {
  const envelope = (v: number, mem: Record<string, MemoryState>) =>
    JSON.stringify({
      schemaVersion: v,
      exportedAt: new Date(T0).toISOString(),
      state: { mem, clockOffset: 0, streak: { count: 1, last: null }, drafts: {} },
      log: [],
    });

  it("accepts and migrates a v2 backup", () => {
    const r = parseEnvelope(envelope(2, { a: v2Mem() }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.mem.a.difficulty).toBeCloseTo(3.7, 6);
  });

  it("accepts a v1 backup", () => {
    expect(parseEnvelope(envelope(1, { a: v2Mem() })).ok).toBe(true);
  });

  it("accepts a v3 backup without touching it", () => {
    const r = parseEnvelope(
      envelope(3, { a: { ...v2Mem(), difficulty: 7, lastReview: T0 } }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.mem.a.difficulty).toBe(7);
  });

  it("rejects a backup from a newer build rather than guessing", () => {
    const r = parseEnvelope(envelope(SCHEMA_VERSION + 1, { a: v2Mem() }));
    expect(r.ok).toBe(false);
  });

  it("rejects a v3 record whose lastReview is not a number", () => {
    const bad = JSON.stringify({
      schemaVersion: 3,
      exportedAt: new Date(T0).toISOString(),
      state: {
        mem: { a: { ...v2Mem(), lastReview: "yesterday" } },
        clockOffset: 0,
        streak: { count: 0, last: null },
        drafts: {},
      },
    });
    expect(parseEnvelope(bad).ok).toBe(false);
  });
});

describe("cross-tab merge with updatedAt", () => {
  const snap = (mem: Record<string, MemoryState>): Snapshot => ({
    mem,
    clockOffset: 0,
    streak: { count: 0, last: null },
    drafts: {},
    focusTrackId: null,
    practicedAt: {},
  });

  it("keeps the later-stamped record even when the other has more reps", () => {
    // The case session 8 could not settle. Reps is a decent proxy for "further
    // along" but it is not the same question as "which happened last".
    const mine = { ...v2Mem(), reps: 9, stability: 5, updatedAt: T0 + DAY };
    const theirs = { ...v2Mem(), reps: 12, stability: 40, updatedAt: T0 };
    expect(mergeSnapshots(snap({ a: mine }), snap({ a: theirs })).mem.a).toEqual(mine);
  });

  it("takes a whole record rather than merging fields", () => {
    // Stability and difficulty are derived from each other; a per-field merge
    // would produce a state neither tab ever held.
    const mine = { ...v2Mem(), stability: 5, difficulty: 9, updatedAt: T0 + DAY };
    const theirs = { ...v2Mem(), stability: 40, difficulty: 2, updatedAt: T0 };
    const merged = mergeSnapshots(snap({ a: mine }), snap({ a: theirs })).mem.a;
    expect(merged.stability).toBe(5);
    expect(merged.difficulty).toBe(9);
  });

  it("falls back to the reps ladder when neither side is stamped", () => {
    const mine = { ...v2Mem(), reps: 9 };
    const theirs = { ...v2Mem(), reps: 12 };
    expect(mergeSnapshots(snap({ a: mine }), snap({ a: theirs })).mem.a.reps).toBe(12);
  });

  it("falls back when only one side is stamped", () => {
    const stamped = { ...v2Mem(), reps: 4, updatedAt: T0 };
    const unstamped = { ...v2Mem(), reps: 12 };
    expect(mergeSnapshots(snap({ a: stamped }), snap({ a: unstamped })).mem.a.reps).toBe(
      12,
    );
  });

  it("still cannot lose a concept only one tab knows about", () => {
    const merged = mergeSnapshots(snap({ a: v2Mem() }), snap({ b: v2Mem() }));
    expect(Object.keys(merged.mem).sort()).toEqual(["a", "b"]);
  });
});

describe("the provenance stamp reaches disk", () => {
  // Found by mutation: deleting the stamp from appendReview broke nothing.
  // Every calibration test built its records by hand, so the one place the
  // stamp is actually applied had no coverage at all — and the stamp is what
  // the entire pre-fix date-cut rests on.
  const review = (over: Partial<ReviewRecord> = {}): ReviewRecord =>
    ({
      ts: T0,
      conceptId: "c1",
      variantId: "c1.v1",
      firstAttemptResult: "pass",
      attempts: 1,
      assistanceLevel: "none",
      rating: null,
      elapsedMs: 1000,
      scheduledIntervalDays: 5,
      actualDelayDays: 0,
      ...over,
    }) as ReviewRecord;

  it("stamps every record written through appendReview", () => {
    appendReview(review());
    const written = loadLog();
    expect(written).toHaveLength(1);
    expect(written[0].provenance).toBe("verified");
  });

  it("stamps a record that arrives without one, rather than trusting the caller", () => {
    appendReview({ ...review(), provenance: undefined });
    expect(loadLog()[0].provenance).toBe("verified");
  });

  it("puts newly written records into the calibration set", () => {
    // The end-to-end version of the same claim: write a review, and it is
    // eligible to train on.
    appendReview(review());
    appendReview(review({ ts: T0 + 1 }));
    expect(calibrationSet(loadLog())).toHaveLength(2);
  });

  it("leaves an unstamped record on disk unstamped", () => {
    // Records already written are immutable. A later append must not quietly
    // launder the ones that came before it.
    map.set(
      LOG_KEY,
      JSON.stringify({ v: 1, epoch: "e1", records: [review({ id: "old" })] }),
    );
    appendReview(review({ id: "new", ts: T0 + 1 }));
    const log = loadLog();
    expect(log.find((r) => r.id === "old")!.provenance).toBeUndefined();
    expect(log.find((r) => r.id === "new")!.provenance).toBe("verified");
    expect(calibrationSet(log).map((r) => r.id)).toEqual(["new"]);
  });

  it("rejects a record claiming an unknown provenance", () => {
    // The field's meaning is negative, so an unrecognised value must not be
    // read as "close enough to verified".
    map.set(
      LOG_KEY,
      JSON.stringify({
        v: 1,
        records: [{ ...review(), provenance: "trust-me" }],
      }),
    );
    expect(loadLog()).toHaveLength(0);
  });
});

describe("pruning the log", () => {
  const rec = (over: Partial<ReviewRecord>): ReviewRecord =>
    ({
      ts: T0,
      conceptId: "c1",
      variantId: "c1.v1",
      firstAttemptResult: "pass",
      attempts: 1,
      assistanceLevel: "none",
      rating: null,
      elapsedMs: 1000,
      scheduledIntervalDays: 5,
      actualDelayDays: 0,
      provenance: "verified",
      ...over,
    }) as ReviewRecord;

  it("does nothing under the limit", () => {
    const log = [rec({}), rec({})];
    expect(pruneLog(log, 10)).toEqual({ kept: log, dropped: 0 });
  });

  it("drops exactly enough to reach the limit", () => {
    const log = Array.from({ length: 50 }, (_, i) => rec({ ts: T0 + i, id: `r${i}` }));
    const { kept, dropped } = pruneLog(log, 30, 2);
    expect(kept).toHaveLength(30);
    expect(dropped).toBe(20);
  });

  it("gives up unverified records before verified ones", () => {
    // Pre-fix records cannot be calibrated against, so they are the cheapest
    // thing to lose.
    const old = Array.from({ length: 20 }, (_, i) =>
      rec({ ts: T0 + i, id: `old${i}`, provenance: undefined }),
    );
    const good = Array.from({ length: 20 }, (_, i) =>
      rec({ ts: T0 + 100 + i, id: `new${i}` }),
    );
    const { kept } = pruneLog([...old, ...good], 25, 1);
    expect(kept.filter((r) => r.provenance === "verified")).toHaveLength(20);
  });

  it("never strands a rarely-reviewed concept", () => {
    // A concept reviewed twice a year must not lose its whole history to one
    // reviewed daily — per-variant calibration needs spread more than depth.
    const busy = Array.from({ length: 200 }, (_, i) =>
      rec({ ts: T0 + i, id: `busy${i}`, conceptId: "busy" }),
    );
    const rare = [
      rec({ ts: T0 - 500, id: "rare1", conceptId: "rare" }),
      rec({ ts: T0 - 400, id: "rare2", conceptId: "rare" }),
    ];
    const { kept } = pruneLog([...rare, ...busy], 50, 5);
    expect(kept.filter((r) => r.conceptId === "rare")).toHaveLength(2);
  });

  it("keeps the survivors in their original order", () => {
    // The log's value is that it is never rewritten. Pruning removes; it must
    // not reorder.
    const log = Array.from({ length: 40 }, (_, i) => rec({ ts: T0 + i, id: `r${i}` }));
    const { kept } = pruneLog(log, 20, 1);
    const order = kept.map((r) => log.indexOf(r));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("keeps the newest review, which is the one that just happened", () => {
    const log = Array.from({ length: 100 }, (_, i) => rec({ ts: T0 + i, id: `r${i}` }));
    const { kept } = pruneLog(log, 20, 1);
    expect(kept.some((r) => r.id === "r99")).toBe(true);
  });

  it("honours the limit even when the floor would protect everything", () => {
    // The floor is a preference, the limit isn't. 30 concepts with 4 records
    // each and a floor of 20 protects all 120, and the old code handed back
    // all 120 for a limit of 50. That left `appendReview` writing a log it had
    // already been told wouldn't fit.
    const log = Array.from({ length: 120 }, (_, i) =>
      rec({ ts: T0 + i, id: `r${i}`, conceptId: `c${i % 30}` }),
    );
    const { kept, dropped } = pruneLog(log, 50, 20);
    expect(kept).toHaveLength(50);
    expect(dropped).toBe(70);
  });

  it("gives up the floor gracefully: newest-per-concept goes last", () => {
    // Three concepts, four records each, floor of 4 so every record sits
    // inside it. Nine have to go, which is everything except one per concept,
    // and the one that survives should be each concept's newest.
    const log = Array.from({ length: 12 }, (_, i) =>
      rec({ ts: T0 + i, id: `r${i}`, conceptId: `c${i % 3}` }),
    );
    const { kept } = pruneLog(log, 3, 4);
    expect(kept.map((r) => r.id).sort()).toEqual(["r10", "r11", "r9"]);
  });

  it("still honours the limit when it is smaller than the concept count", () => {
    // Nothing left to protect. One record each for five concepts, limit two.
    const log = Array.from({ length: 5 }, (_, i) =>
      rec({ ts: T0 + i, id: `r${i}`, conceptId: `c${i}` }),
    );
    const { kept } = pruneLog(log, 2, 20);
    expect(kept.map((r) => r.id)).toEqual(["r3", "r4"]);
  });

  it("has a limit large enough that almost nobody reaches it", () => {
    // 50 reviews a day for a year is ~18k. If this ever drops low enough to
    // prune a normal user, that is a decision, not an accident.
    expect(LOG_LIMIT).toBeGreaterThanOrEqual(20_000);
  });
});
