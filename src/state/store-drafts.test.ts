import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import type { Concept, ReviewRecord } from "../types";

// The draft-invalidation rule, end to end: when an item's version bumps, a
// draft written against the old revision must never load into the rewritten
// challenge — it stays in storage as recoverable text, offered but not used.

const T0 = new Date(2026, 6, 1, 12, 0, 0).getTime();

let map: Map<string, string>;
let queue: boolean[];

function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({ results: [{ name: "t", pass: queue.length ? queue.shift()! : true }] }),
    probe: async () => true,
  }));
}

function seed(drafts: Record<string, string>, mem: Record<string, unknown> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({ v: 2, mem, clockOffset: 0, streak: { count: 0, last: null }, drafts }),
  );
}

/** Clone `c` with its intro (or first variant) rewritten to `version`. */
function rewriteIntro(c: Concept, version: number): Concept {
  return { ...c, intro: { ...c.intro, version } };
}
function rewriteVariant0(c: Concept, version: number): Concept {
  return { ...c, variants: [{ ...c.variants[0], version }, ...c.variants.slice(1)] as Concept["variants"] };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  queue = [];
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

describe("draft invalidation on item version bumps", () => {
  const editorConcept = (s: Store) => s.concepts.find((c) => c.intro.kind !== "predict")!;
  const predictVariantConcept = (s: Store) => s.concepts.find((c) => c.variants[0].kind === "predict")!;

  it("a version-1 item still loads its saved draft (nothing regressed)", () => {
    const s = makeStore();
    const c = editorConcept(s);
    seed({ [c.intro.key]: "my old work" });
    s.init();
    expect(s.draftFor(c.intro)).toBe("my old work");
    expect(s.staleDraftFor(c.intro)).toBeNull();
  });

  it("a rewritten item serves its stub, not the stale draft — which stays recoverable", () => {
    const s = makeStore();
    const base = editorConcept(s);
    const c = rewriteIntro(base, 2);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    seed({ [c.intro.key]: "my old work" });
    s.init();

    // the old draft must NOT auto-fill the rewritten challenge
    expect(s.draftFor(c.intro)).toBe(c.intro.kind === "predict" ? "" : c.intro.stub);
    // but it is offered as recoverable text, not silently dropped
    expect(s.staleDraftFor(c.intro)).toBe("my old work");
  });

  it("a rewritten predict item starts empty instead of loading the old prediction", () => {
    const s = makeStore();
    const base = predictVariantConcept(s);
    const c = rewriteVariant0(base, 2);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    seed({ [c.variants[0].key]: "line one\nline two" });
    s.init();

    expect(s.draftFor(c.variants[0])).toBe("");
    expect(s.staleDraftFor(c.variants[0])).toBe("line one\nline two");
  });

  it("new work on the rewritten item lives beside the old draft, never over it", () => {
    const s = makeStore();
    const base = editorConcept(s);
    const c = rewriteIntro(base, 2);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    seed({ [c.intro.key]: "my old work" });
    s.init();

    expect(s.draftKeyOf(c.intro)).toBe(`${c.intro.key}@v2`);
    s.setDraft(s.draftKeyOf(c.intro), "fresh attempt");
    s.flushPendingSaves();

    expect(s.draftFor(c.intro)).toBe("fresh attempt");
    // once a current draft exists, the stale one stops being offered
    expect(s.staleDraftFor(c.intro)).toBeNull();
    // both survive persistence: the old draft is still recoverable from a backup
    const stored = JSON.parse(map.get(STORAGE_KEY)!).drafts;
    expect(stored[c.intro.key]).toBe("my old work");
    expect(stored[`${c.intro.key}@v2`]).toBe("fresh attempt");
  });

  it("reset-to-stub clears only the current revision's draft", () => {
    const s = makeStore();
    const base = editorConcept(s);
    const c = rewriteIntro(base, 2);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    seed({ [c.intro.key]: "my old work" });
    s.init();
    s.openLesson(c.id);
    s.startChallenge();

    s.setDraft(s.draftKeyOf(c.intro), "fresh attempt");
    s.resetCode();
    expect(s.draftFor(c.intro)).toBe(c.intro.kind === "predict" ? "" : c.intro.stub);
    const stored = JSON.parse(map.get(STORAGE_KEY)!).drafts;
    expect(stored[c.intro.key]).toBe("my old work"); // untouched
    expect(stored[`${c.intro.key}@v2`]).toBeUndefined();
  });

  it("the review log records the version of the item it graded", async () => {
    const s = makeStore();
    const base = s.concepts.find((c) => c.variants[0].kind !== "predict")!;
    const c = rewriteVariant0(base, 3);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    seed(
      {},
      { [c.id]: { stability: 10, difficulty: 0.3, dueAt: T0 - DAY / 2, reps: 3, lapses: 0, vNext: 0 } },
    );
    s.init();
    s.reviewNow(c.id);
    queue.push(true);
    await s.runTests();
    s.rate(false);

    const records = JSON.parse(map.get(LOG_KEY)!).records as ReviewRecord[];
    expect(records).toHaveLength(1);
    expect(records[0].variantId).toBe(c.variants[0].key);
    expect(records[0].itemVersion).toBe(3);
  });
});
