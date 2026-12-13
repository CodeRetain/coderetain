import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  asOpenItem,
  load,
  mergeSnapshots,
  save,
  type OpenItem,
  type Snapshot,
} from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState } from "../types";

// Schema v6 adds one field: the challenge this tab currently has open, so a
// reload between an all-green run and its hard/easy rating can't lose the
// review outright. Same risk shape as v4/v5 — a snapshot written before this
// existed has to keep loading, and the new field has to survive a save, a
// reload, and an adversarial cross-tab merge without resurrecting a record a
// tab just finished.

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

const openItem = (over: Partial<OpenItem> = {}): OpenItem => ({
  conceptId: "closures",
  mode: "review",
  variantIdx: 1,
  hintTier: 0,
  coldAttempt: false,
  itemVersion: 1,
  passed: true,
  startedAt: T0,
  attempts: 1,
  firstResult: "pass",
  assistAtPass: "none",
  prevDueAt: T0 - DAY,
  revision: { conceptId: "closures", reps: 3, vNext: 1 },
  misconception: null,
  ...over,
});

/** A v5 snapshot exactly as it sits on disk today: no openItem in it at all. */
function seedV5() {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 5,
      mem: { closures: mem() },
      clockOffset: 0,
      streak: { count: 4, last: 20_000 },
      drafts: {},
      focusTrackId: null,
      practicedAt: {},
    }),
  );
}

describe("loading a snapshot written before openItem existed", () => {
  it("upgrades without losing anything, and reads as nothing open", () => {
    seedV5();
    const s = load()!;
    expect(s.mem.closures.reps).toBe(3);
    expect(s.streak).toEqual({ count: 4, last: 20_000 });
    expect(s.openItem).toBeUndefined();
    expect(s.openItemAt).toBeUndefined();
  });
});

describe("round trip", () => {
  it("saves and reloads an open record and its stamp", () => {
    const rec = openItem();
    save(snap({ openItem: rec, openItemAt: T0 }));
    expect(JSON.parse(map.get(STORAGE_KEY)!).v).toBe(SCHEMA_VERSION);
    expect(load()!.openItem).toEqual(rec);
    expect(load()!.openItemAt).toBe(T0);
  });

  it("round-trips a misconception hit and a null revision", () => {
    const rec = openItem({
      revision: null,
      misconception: { id: "m1", note: "n", fix: "f", confident: false },
    });
    save(snap({ openItem: rec, openItemAt: T0 }));
    expect(load()!.openItem).toEqual(rec);
  });

  it("saves and reloads nothing open", () => {
    save(snap({ openItem: undefined }));
    expect(load()!.openItem).toBeUndefined();
  });
});

describe("asOpenItem defensiveness", () => {
  it("a malformed record loads as absent rather than throwing", () => {
    for (const junk of [
      "closures",
      7,
      null,
      {},
      { conceptId: "closures" }, // missing everything else
      { ...openItem(), mode: "napping" },
      { ...openItem(), assistAtPass: "cheated" },
      { ...openItem(), firstResult: "maybe" },
      { ...openItem(), revision: { conceptId: "closures" } }, // missing reps/vNext
      { ...openItem(), misconception: { id: "m1" } }, // missing note/fix/confident
      // counters index or count things: the hint ladder offers the next hint
      // where hintTier === i, so -1 or 1.5 matches no rung and the reveal
      // button never shows
      { ...openItem(), hintTier: -1 },
      { ...openItem(), hintTier: 1.5 },
      { ...openItem(), variantIdx: -1 },
      { ...openItem(), variantIdx: 0.5 },
      { ...openItem(), attempts: -2 },
      { ...openItem(), itemVersion: 0 }, // versions start at 1
      { ...openItem(), itemVersion: 1.5 },
      { ...openItem(), revision: { conceptId: "closures", reps: -1, vNext: 0 } },
      { ...openItem(), revision: { conceptId: "closures", reps: 2, vNext: 0.5 } },
    ]) {
      expect(asOpenItem(junk), `should reject ${JSON.stringify(junk)}`).toBeUndefined();
    }
  });

  it("does not throw or drop the rest of the snapshot when openItem is junk", () => {
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 6,
        mem: { closures: mem() },
        clockOffset: 0,
        streak: { count: 0, last: null },
        drafts: {},
        focusTrackId: null,
        practicedAt: {},
        openItem: "not a record",
        openItemAt: T0,
      }),
    );
    const s = load();
    expect(s).not.toBeNull();
    expect(s!.openItem).toBeUndefined();
    expect(s!.openItemAt).toBe(T0);
    expect(s!.mem.closures.reps).toBe(3);
  });

  it("accepts a passed record and a fresh mid-attempt record alike", () => {
    expect(asOpenItem(openItem({ passed: true }))).toEqual(openItem({ passed: true }));
    expect(
      asOpenItem(openItem({ passed: false, firstResult: null, attempts: 0 })),
    ).toEqual(openItem({ passed: false, firstResult: null, attempts: 0 }));
  });
});

describe("cross-tab merge", () => {
  it("keeps whichever side set or cleared its record more recently", () => {
    const mine = snap({
      openItem: openItem({ conceptId: "arrays" }),
      openItemAt: T0 + DAY,
    });
    const theirs = snap({
      openItem: openItem({ conceptId: "closures" }),
      openItemAt: T0,
    });
    expect(mergeSnapshots(mine, theirs).openItem?.conceptId).toBe("arrays");
    expect(mergeSnapshots(theirs, mine).openItem?.conceptId).toBe("arrays");
  });

  it("a clear beats an older record instead of being undone by it — the resurrection case", () => {
    // the bug the stamp exists for: a tab that just finished (or dismissed)
    // its own open item must not have the pre-clear record handed straight
    // back to it by the next merge
    const cleared = snap({ openItem: undefined, openItemAt: T0 + DAY });
    const onDisk = snap({ openItem: openItem(), openItemAt: T0 });
    const merged = mergeSnapshots(cleared, onDisk);
    expect(merged.openItem).toBeUndefined();
    expect(merged.openItemAt).toBe(T0 + DAY);
  });

  it("adopts the other tab's record when this one never opened anything", () => {
    // unstamped (never touched this boot) is older than any stamped side —
    // nothing before v6 could have written one at all
    const merged = mergeSnapshots(snap(), snap({ openItem: openItem(), openItemAt: T0 }));
    expect(merged.openItem).toEqual(openItem());
    expect(merged.openItemAt).toBe(T0);
  });

  it("two unstamped sides stay at nothing open", () => {
    const merged = mergeSnapshots(snap(), snap());
    expect(merged.openItem).toBeUndefined();
    expect(merged.openItemAt).toBeUndefined();
  });

  it("an unstamped local clear does not win against a stamped disk record", () => {
    // "never opened one" (this boot) must not read as "cleared" — only an
    // explicit clear, which always stamps, may beat a record on disk
    const local = snap({ openItem: undefined, openItemAt: undefined });
    const onDisk = snap({ openItem: openItem(), openItemAt: T0 });
    expect(mergeSnapshots(local, onDisk).openItem).toEqual(openItem());
  });
});
