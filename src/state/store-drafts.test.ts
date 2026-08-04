import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { STORAGE_KEY, LOG_KEY } from "./persistence";
import { DAY } from "../engine/scheduler";
import {
  isEditorItem,
  type Concept,
  type MemoryState,
  type ReviewRecord,
} from "../types";

// The draft-invalidation rule, end to end: when an item's version bumps, a
// draft written against the old revision must never load into the rewritten
// challenge — it stays in storage as recoverable text, offered but not used.

const T0 = new Date(2026, 6, 1, 12, 0, 0).getTime();

let map: Map<string, string>;
let queue: boolean[];
/** what the sandbox "prints" — predicts are graded against these lines */
let logs: string[];

function makeStore(): Store {
  return new Store(() => ({
    run: async (p) =>
      p.mode === "exec"
        ? { ok: true, logs }
        : { results: [{ name: "t", pass: queue.length ? queue.shift()! : true }] },
    probe: async () => true,
  }));
}

function seed(drafts: Record<string, string>, mem: Record<string, unknown> = {}) {
  map.set(
    STORAGE_KEY,
    JSON.stringify({
      v: 2,
      mem,
      clockOffset: 0,
      streak: { count: 0, last: null },
      drafts,
    }),
  );
}

/** Clone `c` with its intro (or first variant) rewritten to `version`. */
function rewriteIntro(c: Concept, version: number): Concept {
  return { ...c, intro: { ...c.intro, version } };
}
function rewriteVariant0(c: Concept, version: number): Concept {
  return {
    ...c,
    variants: [
      { ...c.variants[0], version },
      ...c.variants.slice(1),
    ] as Concept["variants"],
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  map = new Map();
  queue = [];
  logs = [];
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
  const predictVariantConcept = (s: Store) =>
    s.concepts.find((c) => c.variants[0].kind === "predict")!;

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
    expect(s.draftFor(c.intro)).toBe(isEditorItem(c.intro) ? c.intro.stub : "");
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
    expect(s.draftFor(c.intro)).toBe(isEditorItem(c.intro) ? c.intro.stub : "");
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
      {
        [c.id]: {
          stability: 10,
          difficulty: 0.3,
          dueAt: T0 - DAY / 2,
          reps: 3,
          lapses: 0,
          vNext: 0,
        },
      },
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

// A draft is unfinished work. Once an item reaches a terminal outcome the
// buffer stops being unfinished work and becomes the answer — and an answer
// waiting in the editor is how a later review gets passed without recalling
// anything. The scheduler and the review log cannot tell that pass apart from
// a real one, so the draft has to go at the moment the item completes.

const editorMem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 10,
  difficulty: 0.3,
  dueAt: T0 - DAY / 2,
  reps: 3,
  lapses: 0,
  vNext: 0,
  ...over,
});

describe("a completed item never prefills its own answer", () => {
  const editorVariant = (s: Store) =>
    s.concepts.find((c) => c.variants[0].kind !== "predict")!;
  const predictVariant = (s: Store) =>
    s.concepts.find((c) => c.variants[0].kind === "predict")!;
  const introConcept = (s: Store) => s.concepts.find((c) => c.intro.kind !== "predict")!;

  it("a passed editor variant opens from its stub when the rotation comes round", async () => {
    const s = makeStore();
    const c = editorVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "the whole answer");
    queue.push(true);
    await s.runTests();
    s.rate(false);

    expect(s.draftFor(it)).toBe((it as { stub: string }).stub);
    expect(s.staleDraftFor(it)).toBeNull();
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts[it.key]).toBeUndefined();
  });

  it("a passed predict variant reopens empty", async () => {
    const s = makeStore();
    const c = predictVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    // predicts grade against the sandbox's logs, so the fake speaks the answer
    s.setDraft(s.draftKeyOf(it), "42");
    logs = ["42"];
    await s.runTests();
    expect(s.state.passed).toBe(true);
    s.rate(false);

    expect(s.draftFor(it)).toBe("");
    expect(JSON.parse(map.get(STORAGE_KEY)!).drafts[it.key]).toBeUndefined();
  });

  it("an intro pass drops its draft too", async () => {
    const s = makeStore();
    const c = introConcept(s);
    s.init();
    s.openLesson(c.id);
    s.startChallenge();

    s.setDraft(s.draftKeyOf(c.intro), "the whole answer");
    queue.push(true);
    await s.runTests();

    expect(s.state.mem[c.id].reps).toBe(1);
    expect(s.draftFor(c.intro)).toBe((c.intro as { stub: string }).stub);
  });

  it("giving up drops the draft — the next variant is a fresh measurement", async () => {
    const s = makeStore();
    const c = editorVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "half an attempt");
    queue.push(false);
    await s.runTests();
    s.giveUp();

    expect(s.state.mem[c.id].relearn).toBe(true);
    expect(s.draftFor(it)).toBe((it as { stub: string }).stub);
  });

  it("a corrective completion drops the draft", async () => {
    const s = makeStore();
    const c = editorVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem({ relearn: true }) });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "the whole answer");
    queue.push(true);
    await s.runTests(); // relearn items commit at pass time, no rating

    expect(s.state.outcome?.kind).toBe("corrective");
    expect(s.draftFor(it)).toBe((it as { stub: string }).stub);
  });

  it("failed work is kept — an unfinished attempt survives a reload", async () => {
    const s = makeStore();
    const c = editorVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "not right yet");
    queue.push(false);
    await s.runTests();
    s.flushPendingSaves();

    expect(s.draftFor(it)).toBe("not right yet");
    const reloaded = makeStore();
    reloaded.init();
    expect(reloaded.draftFor(it)).toBe("not right yet");
  });

  it("abandoned work is kept — leaving mid-attempt is not completing it", () => {
    const s = makeStore();
    const c = editorVariant(s);
    const it = c.variants[0];
    seed({}, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "halfway through");
    s.goHome();
    s.flushPendingSaves();

    const reloaded = makeStore();
    reloaded.init();
    expect(reloaded.draftFor(it)).toBe("halfway through");
  });

  it("completing the current revision leaves an older revision recoverable", async () => {
    const s = makeStore();
    const base = s.concepts.find((c) => c.variants[0].kind !== "predict")!;
    const c = rewriteVariant0(base, 2);
    s.concepts = s.concepts.map((x) => (x.id === c.id ? c : x));
    const it = c.variants[0];
    seed({ [it.key]: "work from the old revision" }, { [c.id]: editorMem() });
    s.init();
    s.reviewNow(c.id);

    s.setDraft(s.draftKeyOf(it), "answer to the rewrite");
    queue.push(true);
    await s.runTests();
    s.rate(false);

    // the v2 draft is gone, the v1 one is still there to be recovered
    expect(s.draftFor(it)).toBe((it as { stub: string }).stub);
    expect(s.staleDraftFor(it)).toBe("work from the old revision");
    const stored = JSON.parse(map.get(STORAGE_KEY)!).drafts;
    expect(stored[it.key]).toBe("work from the old revision");
    expect(stored[`${it.key}@v2`]).toBeUndefined();
  });
});
