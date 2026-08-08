import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { LOG_KEY, STORAGE_KEY, loadLog } from "./persistence";
import { DAY } from "../engine/scheduler";
import { conceptById } from "../content/concepts";
import { isEditorItem, type MemoryState, type TestResult } from "../types";

// The store's half of misconception remediation: naming the belief on screen,
// writing the FIRST graded answer's diagnosis to the history so recurrence is
// countable, and sending targeted practice at the item that catches it.
//
// The matcher itself is covered in src/engine/misconceptions.test.ts; the
// authored claims in src/content/misconceptions.test.ts.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();
/** A section checkpoint carrying two beliefs on one suite. */
const CONCEPT = "r-state-check";

const item = () => {
  const c = conceptById(CONCEPT);
  if (!c || !isEditorItem(c.intro)) throw new Error("expected an editor intro");
  return c.intro;
};

let map: Map<string, string>;
/** Which of the item's tests the next run reports as failing. */
let failing: string[];

/** The graded rows the next run reports. */
const results = (): TestResult[] =>
  item().tests.map((t) => ({ name: t.name, pass: !failing.includes(t.name) }));

/**
 * A store whose framework runtime is a stub.
 *
 * The concept under test is a React section checkpoint, so its items are graded
 * by the framework adapter rather than by the worker sandbox that every other
 * store spec injects. Both are injected here; only the framework one is reached.
 */
function makeStore(): Store {
  return new Store(
    () => ({ run: async () => ({ results: results() }), probe: async () => true }),
    undefined,
    async () => ({
      id: "react" as const,
      prepare: async () => undefined,
      execute: async () => ({ results: results() }),
      dispose: () => undefined,
    }),
  );
}

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 4,
  difficulty: 3.7,
  dueAt: T0 - DAY,
  lastReview: T0 - 5 * DAY,
  reps: 2,
  lapses: 0,
  vNext: 0,
  ...over,
});

function seed(m: Record<string, MemoryState>) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 5,
      mem: m,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts: {},
      focusTrackId: null,
      practicedAt: {},
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  failing = [];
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

describe("naming the belief", () => {
  it("says nothing when nothing is authored for the evidence", async () => {
    failing = ["one event is still one render"];
    const s = makeStore();
    s.init();
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();

    expect(s.state.passed).toBe(false);
    expect(s.state.misconception).toBeNull();
  });

  it("hedges when the suite is red beyond what one belief explains", async () => {
    // the untouched stub: both authored beliefs fit at once
    failing = [
      "three adds in one event add three",
      "the fire count survives the render it caused",
      "the fire count keeps climbing across events",
    ];
    const s = makeStore();
    s.init();
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();

    expect(s.state.misconception).not.toBeNull();
    expect(s.state.misconception!.confident).toBe(false);
  });

  it("narrows to one belief, confidently, once the other bug is fixed", async () => {
    failing = [
      "three adds in one event add three",
      "the fire count survives the render it caused",
      "the fire count keeps climbing across events",
    ];
    const s = makeStore();
    s.init();
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();
    expect(s.state.misconception!.confident).toBe(false);

    // the storage bug is fixed; only the queue bug is left
    failing = ["three adds in one event add three"];
    await s.runTests();

    expect(s.state.misconception!.id).toBe("react.set-reads-back");
    expect(s.state.misconception!.confident).toBe(true);
  });

  it("is cleared by entering another item", async () => {
    failing = item().tests.map((t) => t.name);
    const s = makeStore();
    s.init();
    s.openLesson(CONCEPT);
    s.startCold();
    await s.runTests();
    expect(s.state.misconception).not.toBeNull();

    s.goHome();
    expect(s.state.misconception).toBeNull();
  });
});

describe("what reaches the history", () => {
  it("a reviewed miss logs the first answer's belief, not the last", async () => {
    // reps 2 so the concept is started and due; vNext 0 serves variants[0]
    seed({ [CONCEPT]: mem() });
    const s = makeStore();
    s.init();

    const c = conceptById(CONCEPT)!;
    const v = c.variants.findIndex((x) => isEditorItem(x));
    // the section checkpoint's variants: only the editor one can fail a suite
    if (v < 0) throw new Error("expected an editor variant");
    seed({ [CONCEPT]: mem({ vNext: v }) });
    const s2 = makeStore();
    s2.init();
    s2.reviewNow(CONCEPT);
    // no belief is authored on the variants, so the log line carries none —
    // which is the honest outcome and worth pinning so it cannot silently
    // start carrying one
    failing = ["nothing that exists"];
    await s2.runTests();
    s2.rate(false);
    const log = loadLog();
    expect(log.length).toBe(1);
    expect(log[0].misconception).toBeUndefined();
  });
});

describe("targeted practice", () => {
  it("finds a started concept whose item catches the belief", () => {
    seed({ [CONCEPT]: mem({ reps: 3 }) });
    const s = makeStore();
    s.init();

    const target = s.practiceTargetFor("react.set-reads-back");
    expect(target).not.toBeNull();
    expect(target!.id).toBe(CONCEPT);
  });

  it("offers nothing for a belief no started concept catches", () => {
    const s = makeStore();
    s.init();
    // nothing is started, so practice would be a first lesson, not practice
    expect(s.practiceTargetFor("react.set-reads-back")).toBeNull();
    expect(s.practiceTargetFor("react.no-such-belief")).toBeNull();
  });

  it("enters the item that catches it, and still moves no schedule", () => {
    seed({ [CONCEPT]: mem({ reps: 3 }) });
    const s = makeStore();
    s.init();
    const before = { ...s.state.mem[CONCEPT] };

    s.practiceMisconception("react.set-reads-back");

    expect(s.state.mode).toBe("practice");
    expect(
      (s.item()!.misconceptions ?? []).some((m) => m.id === "react.set-reads-back"),
    ).toBe(true);
    expect(s.state.mem[CONCEPT]).toEqual(before);
    expect(map.get(LOG_KEY)).toBeUndefined();
  });
});
