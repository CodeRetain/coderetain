import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

// Two tabs on one localStorage. The store under test is the tab that has been
// sitting open; the "other tab" is a raw write into the same map, which is
// exactly how its work arrives. Both halves of the hazard are here: the
// snapshot is saved wholesale and can revert another tab's session, and the
// log is a read-modify-write that can drop a record.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 0.3,
  dueAt: T0 - DAY / 2,
  reps: 3,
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

/** what another tab leaves behind after a save */
function otherTabSaves(over: Partial<Record<string, unknown>> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 2,
      mem: {},
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
      savedAt: T0,
      ...over,
    }),
  );
}

const diskMem = (): Record<string, MemoryState> =>
  (JSON.parse(map.get(STORAGE_KEY)!) as { mem: Record<string, MemoryState> }).mem;

const diskLog = (): ReviewRecord[] => {
  const raw = map.get(LOG_KEY);
  return raw ? ((JSON.parse(raw) as { records: ReviewRecord[] }).records ?? []) : [];
};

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

describe("a second tab writing the snapshot", () => {
  it("does not lose the other tab's session to this tab's next save", () => {
    const s = makeStore();
    s.init(); // boots with nothing: mem is empty in memory
    expect(s.state.mem).toEqual({});

    otherTabSaves({ mem: { closures: mem({ reps: 7 }) }, streak: { count: 4, last: 20_000 } });
    s.applyExternalWrite(STORAGE_KEY);
    expect(s.state.mem.closures.reps).toBe(7);
    expect(s.state.streak).toEqual({ count: 4, last: 20_000 });

    // anything at all that persists from this tab used to write the empty
    // boot-time mem straight over the other tab's seven reps
    s.setDraft("closures.v1", "const x = 1;");
    s.flushPendingSaves();
    expect(diskMem().closures.reps).toBe(7);
  });

  it("keeps each tab's own concepts and the further-along state of a shared one", () => {
    const s = makeStore();
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 2,
        mem: { closures: mem({ reps: 5 }), arrays: mem({ reps: 2 }) },
        clockOffset: 0,
        streak: { count: 1, last: 10 },
        drafts: {},
        savedAt: T0,
      }),
    );
    s.init();

    // the other tab reviewed closures twice more and started a new concept
    otherTabSaves({
      mem: { closures: mem({ reps: 7 }), arrays: mem({ reps: 1 }), "r-memo": mem({ reps: 1 }) },
      streak: { count: 2, last: 11 },
    });
    s.applyExternalWrite(STORAGE_KEY);

    expect(s.state.mem.closures.reps).toBe(7); // theirs is further along
    expect(s.state.mem.arrays.reps).toBe(2); // ours is
    expect(s.state.mem["r-memo"].reps).toBe(1); // only they have seen it
    expect(s.state.streak).toEqual({ count: 2, last: 11 });
  });

  it("keeps the draft being typed here and adopts one only the other tab has", () => {
    const s = makeStore();
    s.init();
    s.setDraft("closures.v1", "mine, mid-keystroke");

    otherTabSaves({ drafts: { "closures.v1": "theirs", "arrays.intro": "only theirs" } });
    s.applyExternalWrite(STORAGE_KEY);

    const c = s.concepts.find((x) => x.id === "closures")!;
    expect(s.draftFor(c.variants[0])).toBe("mine, mid-keystroke");
    s.flushPendingSaves();
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts["arrays.intro"]).toBe("only theirs");
  });

  it("adopts a reset from another tab instead of saving the wiped progress back", () => {
    const s = makeStore();
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 2,
        mem: { closures: mem() },
        clockOffset: 0,
        streak: { count: 3, last: 10 },
        drafts: {},
        savedAt: T0,
      }),
    );
    s.init();
    expect(s.state.mem.closures).toBeDefined();

    map.delete(STORAGE_KEY); // the other tab reset progress
    s.applyExternalWrite(STORAGE_KEY);

    expect(s.state.mem).toEqual({});
    expect(s.state.streak).toEqual({ count: 0, last: null });
    expect(diskMem()).toEqual({});
  });

  it("does not mistake a tab that has never saved for a reset", () => {
    const s = makeStore();
    s.init(); // nothing on disk, nothing saved yet
    s.reviewNow("closures");
    expect(s.state.view).toBe("challenge");

    s.reconcile(); // e.g. the tab coming back to the foreground

    expect(s.state.view).toBe("challenge"); // not bounced home by a phantom reset
  });

  it("ignores writes under keys that are not ours", () => {
    const s = makeStore();
    s.init();
    s.reviewNow("closures");
    map.delete(STORAGE_KEY);

    s.applyExternalWrite("some-other-app");

    expect(s.state.view).toBe("challenge");
  });

  it("reconciles on foreground, since a storage event is delivered once and never replayed", () => {
    const s = makeStore();
    s.init();
    otherTabSaves({ mem: { closures: mem({ reps: 9 }) } });

    // no applyExternalWrite: this tab was frozen and never received the event
    s.reconcile();

    expect(s.state.mem.closures.reps).toBe(9);
  });
});

describe("a second tab writing the review log", () => {
  const conceptOf = (s: Store) =>
    s.concepts.find((x) => x.variants[0].kind !== "predict" && x.variants[1].kind !== "predict")!;

  async function reviewOnce(s: Store, id: string) {
    s.reviewNow(id);
    await s.runTests();
    s.rate(true);
  }

  it("restores a record another tab's stale write dropped", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    map.set(
      STORAGE_KEY,
      JSON.stringify({ v: 2, mem: { [c.id]: mem() }, clockOffset: 0, streak: { count: 0, last: null }, drafts: {} }),
    );
    s.init();
    await reviewOnce(s, c.id);
    expect(diskLog()).toHaveLength(1);

    // another tab, holding a read from before that review, writes its own
    map.set(LOG_KEY, JSON.stringify({ v: 1, records: [] }));
    s.applyExternalWrite(LOG_KEY);

    expect(diskLog()).toHaveLength(1);
    expect(diskLog()[0].conceptId).toBe(c.id);
  });

  it("leaves the log alone when the other tab replaced it wholesale", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    map.set(
      STORAGE_KEY,
      JSON.stringify({ v: 2, mem: { [c.id]: mem() }, clockOffset: 0, streak: { count: 0, last: null }, drafts: {} }),
    );
    s.init();
    await reviewOnce(s, c.id);

    // an import in another tab: a different history under a new epoch
    map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "imported", records: [] }));
    s.applyExternalWrite(LOG_KEY);

    expect(diskLog()).toEqual([]);
  });
});
