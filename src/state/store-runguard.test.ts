import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { MemoryState, ReviewRecord } from "../types";
import type { RunResult, RuntimeAdapter } from "../sandbox/runtime";
import * as analytics from "../lib/analytics";

// Grading is asynchronous, navigation is not. A submission that finishes
// after the learner has left must not be applied to whatever is on screen
// now — the memory record, the streak, the review log and the results dock
// all belong to the item that was actually answered.
//
// Every test here holds a run open, navigates, and only then lets the runtime
// reply. The assertion is always the same: nothing moved.

const T0 = new Date(2026, 6, 1, 12, 0, 0).getTime();

// v3 (FSRS) shape: difficulty on the 1-10 scale, lastReview present. These
// tests are about run guarding, so they seed post-migration state and leave
// schema migration to persistence.test.ts.
const baseMem = (over: Partial<MemoryState> = {}): MemoryState => ({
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
/** the run the fake sandbox is holding open, with the signal it was handed */
let held: { resolve: (r: RunResult) => void; signal?: AbortSignal } | null = null;

/** A sandbox that never answers on its own: each run parks until a test
 * releases it, which is what makes "finished after navigation" reproducible. */
function makeStore(): Store {
  return new Store(() => ({
    run: (_p, _t, signal) =>
      new Promise<RunResult>((resolve) => {
        held = { resolve, signal };
      }),
    probe: async () => true,
  }));
}

const pass = (): RunResult => ({ results: [{ name: "t", pass: true }] });

/** Let the store reach the sandbox: the adapter lookup is awaited, so the run
 * only arrives in the fake a microtask after runTests() returns. */
const reachSandbox = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

function release(r: RunResult = pass()) {
  const h = held;
  held = null;
  h?.resolve(r);
}

function seed(mem: Record<string, MemoryState>, drafts: Record<string, string> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 3,
      mem,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts,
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
  held = null;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a run that outlives its item", () => {
  const editorConcept = (s: Store) =>
    s.concepts.find(
      (x) => x.intro.kind !== "predict" && x.variants[0].kind !== "predict",
    )!;
  const predictVariant = (s: Store) =>
    s.concepts.find((x) => x.variants[0].kind === "predict")!;

  it("navigating home mid-intro leaves memory, streak and the log untouched", async () => {
    const s = makeStore();
    const c = editorConcept(s);
    s.init();
    s.openLesson(c.id);
    s.startChallenge();

    const run = s.runTests();
    s.goHome();
    release();
    await run;

    expect(s.state.mem[c.id]).toBeUndefined();
    expect(s.state.streak.count).toBe(0);
    expect(s.state.outcome).toBeNull();
    expect(logRecords()).toHaveLength(0);
  });

  it("opening another challenge mid-run cannot pass the new item", async () => {
    const s = makeStore();
    const a = editorConcept(s);
    const b = s.concepts.find((x) => x.id !== a.id && x.intro.kind !== "predict")!;
    seed({ [a.id]: baseMem() });
    s.init();

    s.reviewNow(a.id);
    const run = s.runTests();
    await reachSandbox();
    // the learner gives up on the review and goes to read something else
    s.openLesson(b.id);
    s.startChallenge();
    release();
    await run;

    // the arriving result belonged to a's variant, and b is untouched by it
    expect(s.state.conceptId).toBe(b.id);
    expect(s.state.passed).toBe(false);
    expect(s.state.results).toBeNull();
    expect(s.state.mem[a.id]).toEqual(baseMem());
    expect(s.state.mem[b.id]).toBeUndefined();
    expect(logRecords()).toHaveLength(0);
  });

  it("a pending predict cannot grade the item that replaced it", async () => {
    const s = makeStore();
    const c = predictVariant(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);
    s.setDraft(s.draftKeyOf(c.variants[0]), "whatever");

    const run = s.runTests();
    s.goHome();
    release({ logs: ["whatever"] });
    await run;

    expect(s.state.passed).toBe(false);
    expect(s.state.mem[c.id]).toEqual(baseMem());
    expect(logRecords()).toHaveLength(0);
  });

  it("withdraws the run at the sandbox, not just at the store", async () => {
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);

    const run = s.runTests();
    await reachSandbox();
    expect(held?.signal?.aborted).toBe(false);
    s.goHome();
    // the worker is told to stop, so learner code doesn't keep burning a core
    expect(held?.signal?.aborted).toBe(true);
    release({ aborted: true });
    await run;
  });

  it("leaves no spinner behind on the page navigated to", async () => {
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);

    const run = s.runTests();
    expect(s.state.running).toBe(true);
    s.goHome();
    expect(s.state.running).toBe(false);
    release();
    await run;
    expect(s.state.running).toBe(false);
  });

  it("emits no pass or fail event for a run nobody was waiting on", async () => {
    const track = vi.spyOn(analytics, "track");
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);

    const run = s.runTests();
    s.goHome();
    release();
    await run;

    const names = track.mock.calls.map((c) => c[0]);
    expect(names).not.toContain("challenge_pass");
    expect(names).not.toContain("challenge_fail");
    expect(names).not.toContain("first_attempt_success");
    expect(names).not.toContain("review_session_completed");
  });

  it("drops a queued rerun along with the run it would have followed", async () => {
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);

    const run = s.runTests();
    void s.runTests(); // coalesced into a trailing rerun
    s.goHome();
    release();
    await run;

    // the rerun must not fire against an item that is no longer open
    expect(held).toBeNull();
    expect(s.state.running).toBe(false);
    expect(s.state.mem[c.id]).toEqual(baseMem());
  });

  it("a compile still pending after navigation grades nothing", async () => {
    // the compiler chunk is loaded lazily and type-checking has a 10s budget,
    // so this is the run most likely to still be open when the learner leaves
    let releaseCompile: ((r: RunResult) => void) | null = null;
    const tsAdapter: RuntimeAdapter = {
      id: "typescript",
      prepare: async () => {},
      execute: () =>
        new Promise<RunResult>((resolve) => {
          releaseCompile = resolve;
        }),
      dispose: () => {},
    };
    const s = new Store(
      () => ({ run: async () => pass(), probe: async () => true }),
      async () => tsAdapter,
    );
    const c = s.concepts.find(
      (x) => x.meta.runtime === "typescript" && x.variants[0].kind === "predict",
    )!;
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);
    // a prediction that the reply below would score as correct, so nothing but
    // the guard can be what keeps this from passing
    s.setDraft(s.draftKeyOf(c.variants[0]), "42");

    const run = s.runTests();
    await reachSandbox();
    s.goHome();
    releaseCompile!({ ok: true, logs: ["42"], diagnostics: [] });
    await run;

    expect(s.state.passed).toBe(false);
    expect(s.state.results).toBeNull();
    expect(s.state.mem[c.id]).toEqual(baseMem());
    expect(logRecords()).toHaveLength(0);
  });

  it("still applies a run the learner stayed for", async () => {
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.id]: baseMem() });
    s.init();
    s.reviewNow(c.id);

    const run = s.runTests();
    await reachSandbox();
    release();
    await run;

    expect(s.state.passed).toBe(true);
    expect(s.state.results).toHaveLength(1);
    s.rate(true);
    expect(s.state.mem[c.id].stability).toBeGreaterThan(10); // the run landed
    expect(logRecords()).toHaveLength(1);
  });
});

describe("a lesson example that outlives its lesson", () => {
  const jsLessons = (s: Store) =>
    s.concepts.filter((x) => x.meta.runtime === "worker-js" && x.example);

  it("never prints one lesson's output on the next, and never strands its Run button", async () => {
    const s = makeStore();
    const [a, b] = jsLessons(s);
    s.init();
    s.openLesson(a.id);

    const run = s.runExample();
    await reachSandbox();
    expect(s.state.exampleRunning).toBe(true);
    s.openLesson(b.id);
    // the run belonged to a's lesson: b's own Run button is free at once
    expect(s.state.exampleRunning).toBe(false);
    expect(held?.signal?.aborted).toBe(true);
    release({ ok: true, logs: ["from a"] });
    await run;

    expect(s.state.conceptId).toBe(b.id);
    expect(s.state.exampleOut).toBeNull();
    expect(s.state.exampleRunning).toBe(false);
  });

  it("still prints the output of an example the learner stayed for", async () => {
    const s = makeStore();
    const [a] = jsLessons(s);
    s.init();
    s.openLesson(a.id);

    const run = s.runExample();
    await reachSandbox();
    release({ ok: true, logs: ["hello"] });
    await run;

    expect(s.state.exampleRunning).toBe(false);
    expect(s.state.exampleOut).toEqual([{ text: "hello", color: "var(--ed-ink)" }]);
  });
});

describe("a run that hits its budget", () => {
  it("names the budget of the runtime it ran on, not the JS sandbox's", async () => {
    const timedOut: RuntimeAdapter = {
      id: "react",
      prepare: async () => undefined,
      execute: async () => ({ timeout: true }),
      dispose: () => undefined,
    };
    const s = new Store(
      () => ({ run: async () => pass(), probe: async () => true }),
      undefined,
      async () => timedOut,
    );
    const c = s.concepts.find(
      (x) => x.meta.runtime === "react" && x.intro.kind !== "predict",
    )!;
    s.init();
    s.openLesson(c.id);
    s.startChallenge();
    await s.runTests();

    expect(s.state.timedOut).toBe(true);
    expect(s.state.results?.[0].error).toBe("not run — execution terminated at 4s");
  });
});
