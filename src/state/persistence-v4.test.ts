import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  asTrackId,
  load,
  mergeSnapshots,
  parseEnvelope,
  save,
  toEnvelope,
  type Snapshot,
} from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState } from "../types";

// Schema v4 adds one field: the focus track, which steers new instruction.
// The risk here is smaller than v3's but the same in shape — a learner with
// years of history opens the app after an upgrade and something is gone. So
// the v3 snapshot on disk has to keep loading, and the new field has to
// survive a save, a reload, a backup, and another tab.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

let map: Map<string, string>;

beforeEach(() => {
  map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
});

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 4,
  dueAt: T0 + 10 * DAY,
  lastReview: T0,
  reps: 3,
  lapses: 0,
  vNext: 2,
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

/** A v3 snapshot exactly as it sits on disk today: no focus field at all. */
function seedV3(focusless: Record<string, unknown> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 3,
      mem: { closures: mem() },
      clockOffset: 0,
      streak: { count: 4, last: 20_000 },
      drafts: { "closures.intro": "const x = 1;" },
      ...focusless,
    }),
  );
}

describe("loading a snapshot written before focus existed", () => {
  it("upgrades without losing anything", () => {
    seedV3();
    const s = load()!;
    expect(s.mem.closures.stability).toBe(10);
    expect(s.streak).toEqual({ count: 4, last: 20_000 });
    expect(s.drafts["closures.intro"]).toBe("const x = 1;");
  });

  it("reads as no preference, which is the behaviour it was written under", () => {
    seedV3();
    expect(load()!.focusTrackId).toBeNull();
  });

  it("never rejects a snapshot over a focus it cannot make sense of", () => {
    // a build with a track this one does not ship, or plain corruption
    for (const junk of ["css", "", 7, {}, [], true, null]) {
      seedV3({ focusTrackId: junk });
      const s = load();
      expect(s, `focusTrackId ${JSON.stringify(junk)} threw away the snapshot`).not.toBe(
        null,
      );
      expect(s!.focusTrackId).toBeNull();
      expect(s!.mem.closures.reps).toBe(3);
    }
  });
});

describe("round trip", () => {
  it("saves and reloads the focus track and its stamp", () => {
    save(snap({ mem: { closures: mem() }, focusTrackId: "ts", focusSetAt: T0 }));
    expect(JSON.parse(map.get(STORAGE_KEY)!).v).toBe(SCHEMA_VERSION);
    expect(load()!.focusTrackId).toBe("ts");
    expect(load()!.focusSetAt).toBe(T0);
  });

  it("saves and reloads no preference", () => {
    save(snap({ focusTrackId: null }));
    expect(load()!.focusTrackId).toBeNull();
    expect(load()!.focusSetAt).toBeUndefined();
  });

  it("carries through a backup file and back", () => {
    const state = snap({ mem: { closures: mem() }, focusTrackId: "react" });
    const parsed = parseEnvelope(JSON.stringify(toEnvelope(state, T0)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.state.focusTrackId).toBe("react");
  });

  it("accepts a v3 backup, which simply had no focus in it", () => {
    const raw = JSON.stringify({
      schemaVersion: 3,
      exportedAt: new Date(T0).toISOString(),
      state: {
        mem: { closures: mem() },
        clockOffset: 0,
        streak: { count: 2, last: null },
        drafts: {},
      },
    });
    const parsed = parseEnvelope(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.focusTrackId).toBeNull();
      expect(parsed.state.mem.closures.reps).toBe(3);
    }
  });
});

describe("cross-tab merge", () => {
  it("keeps whichever side named it last", () => {
    const mine = snap({ focusTrackId: "vue", focusSetAt: T0 + DAY });
    const theirs = snap({ focusTrackId: "js", focusSetAt: T0 });
    expect(mergeSnapshots(mine, theirs).focusTrackId).toBe("vue");
    expect(mergeSnapshots(theirs, mine).focusTrackId).toBe("vue");
  });

  it("a clear beats an older choice instead of being undone by it", () => {
    // the bug the stamp exists for: without it, "cleared here" and "never
    // chosen here" are both null, and the save that follows a clear reads the
    // old track back off disk and puts it straight back
    const cleared = snap({ focusTrackId: null, focusSetAt: T0 + DAY });
    const onDisk = snap({ focusTrackId: "ts", focusSetAt: T0 });
    expect(mergeSnapshots(cleared, onDisk).focusTrackId).toBeNull();
  });

  it("adopts the other tab's choice when this one never made any", () => {
    const merged = mergeSnapshots(snap(), snap({ focusTrackId: "js", focusSetAt: T0 }));
    expect(merged.focusTrackId).toBe("js");
  });

  it("an unstamped side is older than any stamped one", () => {
    // nothing written before v4 could have set a focus at all
    const legacy = snap({ focusTrackId: null });
    const chosen = snap({ focusTrackId: "react", focusSetAt: T0 });
    expect(mergeSnapshots(legacy, chosen).focusTrackId).toBe("react");
  });

  it("a tab with no focus and nothing on disk stays at no preference", () => {
    const merged = mergeSnapshots(snap(), snap());
    expect(merged.focusTrackId).toBeNull();
    expect(merged.focusSetAt).toBeUndefined();
  });
});

// v5 is one more additive field: what a practice run last showed, so the
// rotation does not restart at the same item every session.
describe("practice history", () => {
  it("a snapshot written before it loads as empty rather than failing", () => {
    seedV3();
    expect(load()!.practicedAt).toEqual({});
  });

  it("survives a save, a reload and a backup round trip", () => {
    save(snap({ practicedAt: { "closures.v2": T0 } }));
    expect(load()!.practicedAt).toEqual({ "closures.v2": T0 });

    const parsed = parseEnvelope(
      JSON.stringify(toEnvelope(snap({ practicedAt: { "closures.v2": T0 } }), T0)),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.state.practicedAt).toEqual({ "closures.v2": T0 });
  });

  it("drops a malformed entry without dropping the snapshot", () => {
    seedV3({ practicedAt: { good: T0, bad: "yesterday", worse: NaN } });
    const s = load()!;
    expect(s.practicedAt).toEqual({ good: T0 });
    expect(s.mem.closures.reps).toBe(3);
  });

  it("merges as a union, keeping the later show per item", () => {
    const merged = mergeSnapshots(
      snap({ practicedAt: { a: T0 + DAY, b: T0 } }),
      snap({ practicedAt: { a: T0, c: T0 } }),
    );
    expect(merged.practicedAt).toEqual({ a: T0 + DAY, b: T0, c: T0 });
  });
});

describe("asTrackId", () => {
  it("passes the tracks we ship and rejects everything else", () => {
    expect(asTrackId("js")).toBe("js");
    expect(asTrackId("ts")).toBe("ts");
    expect(asTrackId("dom")).toBeNull();
    expect(asTrackId(undefined)).toBeNull();
    expect(asTrackId("JS")).toBeNull();
  });
});
