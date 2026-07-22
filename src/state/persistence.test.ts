import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  parseEnvelope,
  toEnvelope,
  load,
  save,
  loadLog,
  appendReview,
  SCHEMA_VERSION,
  STORAGE_KEY,
  LOG_KEY,
  type Snapshot,
} from "./persistence";
import { DAY, localDayNumber, migrateStreakToLocalDays } from "../engine/scheduler";
import type { ReviewRecord } from "../types";

const snapshot: Snapshot = {
  mem: {
    closures: { stability: 4.5, difficulty: 0.3, dueAt: 1_700_000_000_000, reps: 3, lapses: 1, vNext: 1 },
    "r-memo": { stability: 1, difficulty: 0.5, dueAt: null, reps: 1, lapses: 0, vNext: 0 },
  },
  clockOffset: 0,
  streak: { count: 5, last: 1_700_000_000_000 },
  drafts: { "closures.intro": "const x = 1;" },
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
    let live: Snapshot = { mem: {}, clockOffset: 0, streak: { count: 0, last: null }, drafts: {} };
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
    const r = parseEnvelope(JSON.stringify({ schemaVersion: 99, exportedAt: "", state: snapshot }));
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("99");
  });

  it("rejects the whole file when one memory record is malformed", () => {
    const bad = { ...snapshot, mem: { ...snapshot.mem, broken: { stability: "lots" } } };
    const r = parseEnvelope(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }));
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("broken");
  });

  it("drops non-string drafts instead of importing junk", () => {
    const dirty = { ...snapshot, drafts: { good: "ok", bad: 42 } };
    const r = parseEnvelope(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: dirty }));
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
    const r = parseEnvelope(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: "", state: bad }));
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
    expect(migrateStreakToLocalDays({ count: 0, last: null })).toEqual({ count: 0, last: null });
  });
});

describe("review log in the export envelope", () => {
  it("round-trips log records byte for byte", () => {
    const log = [record(), record({ ts: 1_700_100_000_000, rating: null, firstAttemptResult: "fail" })];
    const r = parseEnvelope(JSON.stringify(toEnvelope(snapshot, 1_700_000_000_000, log)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.log).toEqual(log);
  });

  it("drops malformed log records rather than failing the whole import", () => {
    const env = toEnvelope(snapshot, 1_700_000_000_000, [record()]);
    const dirty = { ...env, log: [record(), { ts: "not a number" }, record({ assistanceLevel: "cheated" as never })] };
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
    const env = toEnvelope(snapshot, 1_700_000_000_000, [record({ itemVersion: "two" as never })]);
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
    expect(appendReview(record({ ts: 1_700_200_000_000, assistanceLevel: "solution_revealed" }))).toBe(true);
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

  it("load() migrates a v1 snapshot's streak and passes a v2 streak through", () => {
    const reviewedAt = new Date(2026, 5, 1, 12).getTime();
    const v1 = { v: 1, ...snapshot, streak: { count: 3, last: Math.floor(reviewedAt / DAY) } };
    map.set(STORAGE_KEY, JSON.stringify(v1));
    expect(load()?.streak).toEqual({ count: 3, last: localDayNumber(reviewedAt) });

    const v2 = { v: 2, ...snapshot, streak: { count: 3, last: 12_345 } };
    map.set(STORAGE_KEY, JSON.stringify(v2));
    expect(load()?.streak).toEqual({ count: 3, last: 12_345 });
  });
});
