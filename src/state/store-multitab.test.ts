import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY, toEnvelope } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";

// Two tabs on one localStorage. The store under test is the tab that has been
// sitting open; the "other tab" is a raw write into the same map, which is
// exactly how its work arrives. Both halves of the hazard are here: the
// snapshot is saved wholesale and can revert another tab's session, and the
// log is a read-modify-write that can drop a record.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

// v3 (FSRS) shape: difficulty on the 1-10 scale, lastReview present.
const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 5,
  dueAt: T0 - DAY / 2,
  lastReview: T0 - DAY / 2 - 10 * DAY,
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
      v: 3,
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

    otherTabSaves({
      mem: { closures: mem({ reps: 7 }) },
      streak: { count: 4, last: 20_000 },
    });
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
      mem: {
        closures: mem({ reps: 7 }),
        arrays: mem({ reps: 1 }),
        "r-memo": mem({ reps: 1 }),
      },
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
    // adopted in memory only: writing even an empty snapshot back would fire
    // a storage event at the tab that reset, for nothing
    expect(map.has(STORAGE_KEY)).toBe(false);
  });

  it("a reset here leaves nothing on disk for another open tab to merge its old progress into", () => {
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 3,
        mem: { closures: mem() },
        clockOffset: 0,
        streak: { count: 3, last: 10 },
        drafts: {},
        savedAt: T0,
      }),
    );
    const resetting = makeStore();
    const other = makeStore();
    resetting.init();
    other.init();

    resetting.resetProgress();
    resetting.resetProgress(); // armed, then confirmed
    // the snapshot has to stay absent until a real action here saves again:
    // a present-but-empty one reads to the other tab as progress to merge
    // over, not as a reset to adopt
    expect(map.has(STORAGE_KEY)).toBe(false);

    other.applyExternalWrite(STORAGE_KEY);
    expect(other.state.mem).toEqual({});
    expect(other.state.streak).toEqual({ count: 0, last: null });

    // and the other tab's next save carries the reset, not its old state
    other.setDraft("closures.v1", "x");
    other.flushPendingSaves();
    expect(diskMem()).toEqual({});
  });

  it("an import replaces what is on disk instead of folding the old progress back in", () => {
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 3,
        mem: { closures: mem({ reps: 9 }), arrays: mem({ reps: 4 }) },
        clockOffset: 0,
        streak: { count: 30, last: 10 },
        drafts: {},
        savedAt: T0,
      }),
    );
    const s = makeStore();
    s.init();

    const backup = toEnvelope(
      {
        mem: { closures: mem({ reps: 1 }) },
        clockOffset: 0,
        streak: { count: 2, last: 5 },
        drafts: {},
        focusTrackId: null,
        practicedAt: {},
      },
      T0,
    );
    expect(s.importProgress(JSON.stringify(backup))).toBe(true);

    expect(Object.keys(diskMem())).toEqual(["closures"]);
    expect(diskMem().closures.reps).toBe(1);
    expect(JSON.parse(map.get(STORAGE_KEY)!).streak).toEqual({ count: 2, last: 5 });

    // the next ordinary save does not bring the replaced progress back either
    s.setDraft("closures.v1", "x");
    s.flushPendingSaves();
    expect(Object.keys(diskMem())).toEqual(["closures"]);
  });

  describe("an import in another tab", () => {
    const before = () =>
      map.set(
        STORAGE_KEY,
        JSON.stringify({
          v: 6,
          mem: { closures: mem({ reps: 9 }), arrays: mem({ reps: 4 }) },
          clockOffset: 0,
          streak: { count: 30, last: 10 },
          drafts: {},
          focusTrackId: null,
          practicedAt: {},
          savedAt: T0,
        }),
      );
    const backup = JSON.stringify(
      toEnvelope(
        {
          mem: { closures: mem({ reps: 1 }) },
          clockOffset: 0,
          streak: { count: 2, last: 5 },
          drafts: {},
          focusTrackId: null,
          practicedAt: {},
        },
        T0,
      ),
    );
    const restored = (s: Store) => {
      expect(Object.keys(s.state.mem)).toEqual(["closures"]);
      expect(s.state.mem.closures.reps).toBe(1);
      expect(s.state.streak).toEqual({ count: 2, last: 5 });
    };
    const restoredOnDisk = () => {
      expect(Object.keys(diskMem())).toEqual(["closures"]);
      expect(diskMem().closures.reps).toBe(1);
    };

    it("is adopted whole on the storage event, not merged under this tab's older progress", () => {
      before();
      const importing = makeStore();
      const other = makeStore();
      importing.init();
      other.init();
      other.reviewNow("closures");

      expect(importing.importProgress(backup)).toBe(true);
      other.applyExternalWrite(STORAGE_KEY);

      // a plain merge would keep reps 9, as further along, and keep arrays
      restored(other);
      // the open review was measured against the schedule the import replaced
      expect(other.state.view).toBe("home");
      // adopted in memory only, like a reset
      restoredOnDisk();

      other.setDraft("closures.v1", "x");
      other.flushPendingSaves();
      restoredOnDisk();
    });

    it("is adopted on foreground by a tab that missed the event", () => {
      before();
      const importing = makeStore();
      const other = makeStore();
      importing.init();
      other.init();

      importing.importProgress(backup);
      other.reconcile();

      restored(other);
    });

    it("is never written over by a tab that saves before it hears of it", async () => {
      before();
      const importing = makeStore();
      const other = makeStore();
      importing.init();
      other.init();

      importing.importProgress(backup);
      // no event and no foreground: this tab's next save is the first it knows
      other.setDraft("closures.v1", "x");
      other.flushPendingSaves();
      restoredOnDisk();

      await Promise.resolve();
      restored(other);
      other.setDraft("closures.v1", "y");
      other.flushPendingSaves();
      restoredOnDisk();
    });

    it("is joined quietly by a tab that had nothing of its own yet", async () => {
      const importing = makeStore();
      const fresh = makeStore();
      importing.init();
      fresh.init(); // nothing on disk and nothing done here, so nothing saved

      importing.importProgress(backup);
      fresh.applyExternalWrite(STORAGE_KEY);
      restored(fresh);

      // it joined the restored lineage rather than merely taking its records:
      // its first save afterwards is not mistaken for a stale tab's
      fresh.reviewNow("closures");
      fresh.setDraft("closures.v1", "x");
      fresh.flushPendingSaves();
      await Promise.resolve();
      expect(fresh.state.view).toBe("challenge");
      restoredOnDisk();
    });

    it("leaves snapshots written before epochs existed loading and merging as before", () => {
      before();
      const s = makeStore();
      s.init();
      otherTabSaves({ mem: { closures: mem({ reps: 12 }) } });
      s.applyExternalWrite(STORAGE_KEY);
      expect(s.state.mem.closures.reps).toBe(12);
      expect(s.state.mem.arrays.reps).toBe(4);
      s.setDraft("closures.v1", "x");
      s.flushPendingSaves();
      expect(JSON.parse(map.get(STORAGE_KEY)!)).not.toHaveProperty("epoch");
    });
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
    s.concepts.find(
      (x) => x.variants[0].kind !== "predict" && x.variants[1].kind !== "predict",
    )!;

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
      JSON.stringify({
        v: 3,
        mem: { [c.id]: mem() },
        clockOffset: 0,
        streak: { count: 0, last: null },
        drafts: {},
      }),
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
      JSON.stringify({
        v: 3,
        mem: { [c.id]: mem() },
        clockOffset: 0,
        streak: { count: 0, last: null },
        drafts: {},
      }),
    );
    s.init();
    await reviewOnce(s, c.id);

    // an import in another tab: a different history under a new epoch
    map.set(LOG_KEY, JSON.stringify({ v: 1, epoch: "imported", records: [] }));
    s.applyExternalWrite(LOG_KEY);

    expect(diskLog()).toEqual([]);
  });
});

describe("two tabs grading the same item", () => {
  // The last multi-tab hole. Session 8 deferred it, guessing it needed real
  // leader election. It doesn't. `reps` and `vNext` go up exactly once per
  // graded review, so the revision captured when the item opens works as an
  // optimistic-concurrency token. Check it at commit and the stale grade
  // identifies itself.
  //
  // This is one act of recall, not two sessions. The same item is open in two
  // tabs, the learner solves it in one, then switches to the other where the
  // answer is already in the buffer and presses run.

  const conceptOf = (s: Store) =>
    s.concepts.find(
      (x) => x.variants[0].kind !== "predict" && x.intro.kind !== "predict",
    )!;

  function seed(id: string) {
    map.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 3,
        mem: { [id]: mem() },
        clockOffset: 0,
        streak: { count: 0, last: null },
        drafts: {},
      }),
    );
  }

  /** The other tab finishes its own review of `id`, landing on disk. */
  function otherTabGrades(id: string, over: Partial<MemoryState> = {}) {
    otherTabSaves({
      mem: {
        [id]: mem({ reps: 4, vNext: 1, stability: 27, dueAt: T0 + 27 * DAY, ...over }),
      },
    });
  }

  it("refuses the second grade instead of logging one recall twice", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id);
    s.init();

    s.reviewNow(c.id); // this tab holds revision vNext=0
    await s.runTests();
    otherTabGrades(c.id); // the other tab commits it first
    s.rate(true);

    expect(s.state.outcome?.kind).toBe("superseded");
    expect(diskLog()).toHaveLength(0);
  });

  it("adopts the grade that landed first rather than discarding it", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id);
    s.init();

    s.reviewNow(c.id);
    await s.runTests();
    otherTabGrades(c.id, { stability: 33 });
    s.rate(true);

    // Nothing is lost: the other tab's grading was a real grading of a real
    // attempt. What is refused is the duplicate, not the review.
    expect(s.state.mem[c.id].stability).toBe(33);
    expect(s.state.mem[c.id].reps).toBe(4);
    expect(s.state.sessionDone).toBe(true);
  });

  it("guards give-up on the same token", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id);
    s.init();

    s.reviewNow(c.id);
    otherTabGrades(c.id);
    s.giveUp();

    expect(s.state.outcome?.kind).toBe("superseded");
    expect(diskLog()).toHaveLength(0);
    // no lapse recorded for a review this tab never got to run
    expect(s.state.mem[c.id].lapses).toBe(0);
  });

  it("guards the intro pass too", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    s.init();
    s.openLesson(c.id);
    s.startChallenge();
    otherTabSaves({ mem: { [c.id]: mem({ reps: 1, vNext: 0, stability: 2 }) } });
    await s.runTests();

    expect(s.state.outcome?.kind).toBe("superseded");
    expect(diskLog()).toHaveLength(0);
  });

  it("lets a normal single-tab review through untouched", async () => {
    // The guard must not fire on the ordinary path. A false positive here
    // quietly stops recording reviews, which is worse than the bug it fixes.
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id);
    s.init();

    s.reviewNow(c.id);
    await s.runTests();
    s.rate(true);

    expect(s.state.outcome?.kind).toBe("reviewPass");
    expect(diskLog()).toHaveLength(1);
  });

  it("lets a genuine second review through once the item is reopened", async () => {
    // Two real reviews are two records. The token is captured per session, so
    // reopening after the other tab's write takes the current revision.
    const s = makeStore();
    const c = conceptOf(s);
    seed(c.id);
    s.init();

    otherTabGrades(c.id);
    s.reviewNow(c.id); // opened *after* the other tab's write
    await s.runTests();
    s.rate(true);

    expect(s.state.outcome?.kind).toBe("reviewPass");
    expect(diskLog()).toHaveLength(1);
  });

  it("does not fire when another tab reviewed a different concept", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    const other = s.concepts.find((x) => x.id !== c.id)!;
    seed(c.id);
    s.init();

    s.reviewNow(c.id);
    await s.runTests();
    otherTabSaves({ mem: { [c.id]: mem(), [other.id]: mem({ reps: 9, vNext: 5 }) } });
    s.rate(true);

    expect(s.state.outcome?.kind).toBe("reviewPass");
  });
});

describe("saving merges instead of overwriting", () => {
  // Session 8 made the snapshot mergeable and reconciled on the storage event
  // and on foreground. Both are notifications, and a notification can be
  // missed. Merging at the point of writing turns the repair into a guarantee.
  const conceptOf = (s: Store) =>
    s.concepts.find(
      (x) => x.variants[0].kind !== "predict" && x.intro.kind !== "predict",
    )!;

  it("does not flatten another tab's review that arrived without an event", async () => {
    const s = makeStore();
    const c = conceptOf(s);
    s.init();

    // the other tab reviews; this tab never receives the storage event
    otherTabSaves({ mem: { [c.id]: mem({ reps: 7 }) } });
    s.setDraft("something.v1", "typing here");
    s.flushPendingSaves();

    expect(diskMem()[c.id].reps).toBe(7);
  });

  it("still lets a completed item's draft stay dropped", async () => {
    // The counterpart risk: mergeSnapshots unions draft keys, and a union
    // cannot express a deletion. Folding disk back in wholesale would resurrect
    // the finished answer the session-7 fix drops, which is the exact defect
    // that made the log untrustworthy in the first place.
    const s = makeStore();
    const c = conceptOf(s);
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(c.variants[0]), "the whole answer");
    s.flushPendingSaves();
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts[s.draftKeyOf(c.variants[0])]).toBe(
      "the whole answer",
    );

    await s.runTests();
    s.rate(true);
    s.flushPendingSaves();

    expect(
      JSON.parse(map.get(STORAGE_KEY)!).drafts[s.draftKeyOf(c.variants[0])],
    ).toBeUndefined();
  });
});
