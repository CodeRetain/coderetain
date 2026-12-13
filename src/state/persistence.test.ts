import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  parseEnvelope,
  toEnvelope,
  load,
  save,
  loadLog,
  appendReview,
  clearLog,
  mergeLogs,
  mergeSnapshots,
  repairLog,
  SCHEMA_VERSION,
  STORAGE_KEY,
  LOG_KEY,
  type Snapshot,
} from "./persistence";
import { DAY, localDayNumber, migrateStreakToLocalDays } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

const snapshot: Snapshot = {
  mem: {
    closures: {
      stability: 4.5,
      difficulty: 0.3,
      dueAt: 1_700_000_000_000,
      reps: 3,
      lapses: 1,
      vNext: 1,
    },
    "r-memo": {
      stability: 1,
      difficulty: 0.5,
      dueAt: null,
      reps: 1,
      lapses: 0,
      vNext: 0,
    },
  },
  clockOffset: 0,
  streak: { count: 5, last: 1_700_000_000_000 },
  drafts: { "closures.intro": "const x = 1;" },
  focusTrackId: "react",
  practicedAt: { "closures.v2": 1_700_000_000_000 },
};

function roundTrip(s: Snapshot) {
  const json = JSON.stringify(toEnvelope(s, 1_700_000_000_000));
  const r = parseEnvelope(json);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe("progress export / import", () => {
  it("round-trips a snapshot unchanged", () => {
    expect(roundTrip(snapshot)).toEqual({ ...snapshot, savedAt: undefined });
  });

  it("survives a wipe: export, clear, import gives back identical state", () => {
    const backup = JSON.stringify(toEnvelope(snapshot, 1_700_000_000_000));
    let live: Snapshot = {
      mem: {},
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
      focusTrackId: null,
      practicedAt: {},
    };
    const r = parseEnvelope(backup);
    expect(r.ok).toBe(true);
    if (r.ok) live = r.state;
    expect(live.mem).toEqual(snapshot.mem);
    expect(live.streak).toEqual(snapshot.streak);
    expect(live.drafts).toEqual(snapshot.drafts);
  });

  it("stamps the current schema version and an ISO timestamp", () => {
    const env = toEnvelope(snapshot, 1_700_000_000_000);
    expect(env.schemaVersion).toBe(SCHEMA_VERSION);
    expect(env.exportedAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("rejects non-JSON", () => {
    expect(parseEnvelope("not json")).toMatchObject({ ok: false });
  });

  it("rejects a mismatched schema version rather than guessing", () => {
    const r = parseEnvelope(
      JSON.stringify({ schemaVersion: 99, exportedAt: "", state: snapshot }),
    );
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("99");
  });

  it("rejects the whole file when one memory record is malformed", () => {
    const bad = { ...snapshot, mem: { ...snapshot.mem, broken: { stability: "lots" } } };
    const r = parseEnvelope(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }),
    );
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("broken");
  });

  it("rejects counters that are negative or fractional — a negative vNext indexes no variant", () => {
    for (const over of [{ vNext: -1 }, { reps: 2.5 }, { lapses: -3 }]) {
      const bad = {
        ...snapshot,
        mem: { ...snapshot.mem, closures: { ...snapshot.mem.closures, ...over } },
      };
      const r = parseEnvelope(
        JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }),
      );
      expect(r, JSON.stringify(over)).toMatchObject({ ok: false });
    }
  });

  it("leaves this browser's snapshot epoch out of the file", () => {
    const json = JSON.stringify(
      toEnvelope({ ...snapshot, epoch: "e1" }, 1_700_000_000_000),
    );
    expect(json).not.toContain("epoch");
  });

  it("rejects a due date that overflows to Infinity", () => {
    // JSON has no Infinity, but 1e400 parses to it
    const json = JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      exportedAt: "",
      state: snapshot,
    }).replace(/"dueAt":\d+/, '"dueAt":1e400');
    expect(json).toContain("1e400");
    expect(parseEnvelope(json)).toMatchObject({ ok: false });
  });

  it("drops non-string drafts instead of importing junk", () => {
    const dirty = { ...snapshot, drafts: { good: "ok", bad: 42 } };
    const r = parseEnvelope(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: dirty }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.drafts).toEqual({ good: "ok" });
  });

  it("round-trips a memory record carrying the relearn flag", () => {
    const s: Snapshot = {
      ...snapshot,
      mem: { ...snapshot.mem, closures: { ...snapshot.mem.closures, relearn: true } },
    };
    expect(roundTrip(s).mem.closures.relearn).toBe(true);
  });

  it("rejects a non-boolean relearn flag", () => {
    const bad = {
      ...snapshot,
      mem: { ...snapshot.mem, closures: { ...snapshot.mem.closures, relearn: "yes" } },
    };
    const r = parseEnvelope(
      JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }),
    );
    expect(r).toMatchObject({ ok: false });
  });
});

const record = (over: Partial<ReviewRecord> = {}): ReviewRecord => ({
  ts: 1_700_000_000_000,
  conceptId: "closures",
  variantId: "closures.v1",
  firstAttemptResult: "pass",
  attempts: 1,
  assistanceLevel: "none",
  rating: "easy",
  elapsedMs: 60_000,
  scheduledIntervalDays: 4.6,
  actualDelayDays: 0.2,
  ...over,
});

describe("v1 backup migration", () => {
  it("accepts a v1 envelope, migrating the streak from UTC to local days", () => {
    // a v1 export recorded the UTC day index of a local-noon review
    const reviewedAt = new Date(2026, 5, 1, 12).getTime();
    const v1 = {
      schemaVersion: 1,
      exportedAt: "",
      state: { ...snapshot, streak: { count: 5, last: Math.floor(reviewedAt / DAY) } },
    };
    const r = parseEnvelope(JSON.stringify(v1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.streak).toEqual({ count: 5, last: localDayNumber(reviewedAt) });
    expect(r.log).toEqual([]); // v1 backups predate the review log
  });

  it("a v2 envelope's streak passes through untouched", () => {
    expect(roundTrip(snapshot).streak).toEqual(snapshot.streak);
  });

  it("migrateStreakToLocalDays keeps an empty streak empty", () => {
    expect(migrateStreakToLocalDays({ count: 0, last: null })).toEqual({
      count: 0,
      last: null,
    });
  });
});

describe("review log in the export envelope", () => {
  it("round-trips log records byte for byte", () => {
    const log = [
      record(),
      record({ ts: 1_700_100_000_000, rating: null, firstAttemptResult: "fail" }),
    ];
    const r = parseEnvelope(JSON.stringify(toEnvelope(snapshot, 1_700_000_000_000, log)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.log).toEqual(log);
  });

  it("drops malformed log records rather than failing the whole import", () => {
    const env = toEnvelope(snapshot, 1_700_000_000_000, [record()]);
    const dirty = {
      ...env,
      log: [
        record(),
        { ts: "not a number" },
        record({ assistanceLevel: "cheated" as never }),
      ],
    };
    const r = parseEnvelope(JSON.stringify(dirty));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.log).toEqual([record()]);
  });

  it("keeps records with and without itemVersion — pre-versioning history must survive", () => {
    const log = [record(), record({ ts: 1_700_100_000_000, itemVersion: 2 })];
    const r = parseEnvelope(JSON.stringify(toEnvelope(snapshot, 1_700_000_000_000, log)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.log).toEqual(log);
  });

  it("drops a record whose itemVersion is not a number", () => {
    const env = toEnvelope(snapshot, 1_700_000_000_000, [
      record({ itemVersion: "two" as never }),
    ]);
    const r = parseEnvelope(JSON.stringify(env));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.log).toEqual([]);
  });
});

describe("localStorage round trips", () => {
  let map: Map<string, string>;
  let failWrites: boolean;

  beforeEach(() => {
    map = new Map();
    failWrites = false;
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => {
        if (failWrites) throw new Error("QuotaExceededError");
        map.set(k, String(v));
      },
      removeItem: (k: string) => void map.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("appendReview appends and leaves earlier records byte-identical", () => {
    const first = record();
    expect(appendReview(first)).toBe(true);
    const storedBefore = JSON.parse(map.get(LOG_KEY)!).records[0];
    expect(
      appendReview(
        record({ ts: 1_700_200_000_000, assistanceLevel: "solution_revealed" }),
      ),
    ).toBe(true);
    const stored = JSON.parse(map.get(LOG_KEY)!);
    expect(stored.records).toHaveLength(2);
    expect(stored.records[0]).toEqual(storedBefore);
    expect(loadLog()).toHaveLength(2);
  });

  it("loadLog survives corrupt json and junk records", () => {
    map.set(LOG_KEY, "{corrupt");
    expect(loadLog()).toEqual([]);
    map.set(LOG_KEY, JSON.stringify({ v: 1, records: [record(), 42, null] }));
    expect(loadLog()).toEqual([record()]);
  });

  it("appendReview and save report failure instead of throwing when storage is full", () => {
    failWrites = true;
    expect(appendReview(record())).toBe(false);
    expect(save(snapshot)).toBeNull();
  });

  // Two tabs, one key, no lock between the read and the write. The "other tab"
  // here is a raw write into the map, which is exactly how its work arrives.
  describe("a second tab writing the same log", () => {
    const ids = () => loadLog().map((r) => r.ts);
    const stored = () =>
      JSON.parse(map.get(LOG_KEY)!) as { epoch?: string; records: ReviewRecord[] };
    /** what another tab writes after building on the read it holds */
    const otherTabWrites = (
      base: { epoch?: string; records: ReviewRecord[] },
      rec: ReviewRecord,
    ) =>
      map.set(
        LOG_KEY,
        JSON.stringify({ v: 1, epoch: base.epoch, records: [...base.records, rec] }),
      );

    const r1 = record({ ts: 1 });
    const r2 = record({ ts: 2 });
    const r3 = record({ ts: 3 });
    const other = record({ ts: 99, conceptId: "arrays" });

    it("stamps an id on write and leaves an existing one alone", () => {
      appendReview(r1);
      expect(typeof stored().records[0].id).toBe("string");
      appendReview({ ...r2, id: "already-mine" });
      expect(stored().records[1].id).toBe("already-mine");
    });

    it("restores a record the other tab's stale read wrote over", () => {
      appendReview(r1);
      const staleRead = stored(); // what a second tab holding an older read has
      appendReview(r2);
      otherTabWrites(staleRead, other); // r2 is gone from disk

      expect(ids()).toEqual([1, 99]);
      appendReview(r3);
      expect(ids()).toEqual([1, 99, 2, 3]);
    });

    it("repairs without waiting for the next review", () => {
      appendReview(r1);
      appendReview(r2);
      map.set(LOG_KEY, JSON.stringify({ v: 1, records: [stored().records[0]] }));

      expect(repairLog()).toBe(true);
      expect(ids()).toEqual([1, 2]);
      expect(repairLog()).toBe(false); // nothing left to put back
    });

    it("does not duplicate a record the other tab already saw", () => {
      appendReview(r1);
      otherTabWrites(stored(), other); // its read included r1
      appendReview(r2);
      expect(ids()).toEqual([1, 99, 2]);
    });

    it("gives up its records when the other tab replaced the history wholesale", () => {
      appendReview(r1);
      // an import in another tab: new epoch, and r1 belongs to a log that is gone
      map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "imported", records: [other] }));

      expect(repairLog()).toBe(false);
      expect(ids()).toEqual([99]);
      appendReview(r2);
      expect(ids()).toEqual([99, 2]); // r1 stays gone
    });

    it("honours a reset in the other tab instead of restoring what it wiped", () => {
      appendReview(r1);
      appendReview(r2);
      map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "after-reset", records: [] }));

      expect(repairLog()).toBe(false);
      appendReview(r3);
      expect(ids()).toEqual([3]);
    });

    it("clearLog leaves a tombstone, not an absent key", () => {
      appendReview(r1);
      clearLog();
      expect(map.has(LOG_KEY)).toBe(true);
      expect(loadLog()).toEqual([]);
      expect(stored().epoch).toEqual(expect.any(String));
    });
  });

  it("load() migrates a v1 snapshot's streak and passes a v2 streak through", () => {
    const reviewedAt = new Date(2026, 5, 1, 12).getTime();
    const v1 = {
      v: 1,
      ...snapshot,
      streak: { count: 3, last: Math.floor(reviewedAt / DAY) },
    };
    map.set(STORAGE_KEY, JSON.stringify(v1));
    expect(load()?.streak).toEqual({ count: 3, last: localDayNumber(reviewedAt) });

    const v2 = { v: 2, ...snapshot, streak: { count: 3, last: 12_345 } };
    map.set(STORAGE_KEY, JSON.stringify(v2));
    expect(load()?.streak).toEqual({ count: 3, last: 12_345 });
  });
});

describe("mergeLogs", () => {
  const r = (id: string, ts: number): ReviewRecord => ({
    id,
    ts,
    conceptId: "closures",
    variantId: "closures.v1",
    firstAttemptResult: "pass",
    attempts: 1,
    assistanceLevel: "none",
    rating: "easy",
    elapsedMs: 60_000,
    scheduledIntervalDays: 4.6,
    actualDelayDays: 0.2,
  });

  it("keeps the first log's order and appends only what the second adds", () => {
    const merged = mergeLogs([r("a", 3), r("b", 1)], [r("b", 1), r("c", 2)]);
    expect(merged.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("does not reorder by timestamp — the log is never rewritten, only extended", () => {
    const merged = mergeLogs([r("a", 30)], [r("b", 1)]);
    expect(merged.map((x) => x.ts)).toEqual([30, 1]);
  });

  it("identifies id-less records by their fields so pre-id history still dedupes", () => {
    const old = { ...r("x", 5) };
    delete old.id;
    expect(mergeLogs([old], [{ ...old }])).toHaveLength(1);
  });

  it("treats two different reviews of the same variant as distinct", () => {
    const a = { ...r("x", 5) };
    const b = { ...r("y", 6) };
    delete a.id;
    delete b.id;
    expect(mergeLogs([a], [b])).toHaveLength(2);
  });
});

describe("mergeSnapshots", () => {
  const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
    stability: 4,
    difficulty: 0.3,
    dueAt: 1_700_000_000_000,
    reps: 2,
    lapses: 0,
    vNext: 0,
    ...over,
  });
  const snap = (over: Partial<Snapshot> = {}): Snapshot => ({
    mem: {},
    clockOffset: 0,
    streak: { count: 0, last: null },
    drafts: {},
    focusTrackId: null,
    practicedAt: {},
    ...over,
  });

  it("keeps whichever side is further along, per concept, in both directions", () => {
    const merged = mergeSnapshots(
      snap({ mem: { closures: mem({ reps: 5 }), arrays: mem({ reps: 1 }) } }),
      snap({ mem: { closures: mem({ reps: 2 }), arrays: mem({ reps: 4 }) } }),
    );
    expect(merged.mem.closures.reps).toBe(5);
    expect(merged.mem.arrays.reps).toBe(4);
  });

  it("keeps concepts only one tab has ever seen", () => {
    const merged = mergeSnapshots(
      snap({ mem: { closures: mem() } }),
      snap({ mem: { arrays: mem() } }),
    );
    expect(Object.keys(merged.mem).sort()).toEqual(["arrays", "closures"]);
  });

  it("breaks a rep tie on lapses, then variant cursor, then due date", () => {
    const lapsed = mergeSnapshots(
      snap({ mem: { c: mem({ lapses: 1 }) } }),
      snap({ mem: { c: mem() } }),
    );
    expect(lapsed.mem.c.lapses).toBe(1);

    const cycled = mergeSnapshots(
      snap({ mem: { c: mem() } }),
      snap({ mem: { c: mem({ vNext: 3 }) } }),
    );
    expect(cycled.mem.c.vNext).toBe(3);

    const later = mergeSnapshots(
      snap({ mem: { c: mem() } }),
      snap({ mem: { c: mem({ dueAt: 1_800_000_000_000 }) } }),
    );
    expect(later.mem.c.dueAt).toBe(1_800_000_000_000);
  });

  it("keeps the local draft — that is the buffer being typed into right now", () => {
    const merged = mergeSnapshots(
      snap({ drafts: { "closures.v1": "mine" } }),
      snap({ drafts: { "closures.v1": "theirs", "arrays.intro": "only theirs" } }),
    );
    expect(merged.drafts).toEqual({
      "closures.v1": "mine",
      "arrays.intro": "only theirs",
    });
  });

  it("takes the later streak day, and the longer count on the same day", () => {
    expect(
      mergeSnapshots(
        snap({ streak: { count: 9, last: 5 } }),
        snap({ streak: { count: 1, last: 7 } }),
      ).streak,
    ).toEqual({ count: 1, last: 7 });
    expect(
      mergeSnapshots(
        snap({ streak: { count: 3, last: 7 } }),
        snap({ streak: { count: 6, last: 7 } }),
      ).streak,
    ).toEqual({ count: 6, last: 7 });
  });

  it("leaves the demo clock alone — the offset is this tab's tooling", () => {
    expect(
      mergeSnapshots(snap({ clockOffset: 0 }), snap({ clockOffset: 9 * DAY }))
        .clockOffset,
    ).toBe(0);
  });
});
