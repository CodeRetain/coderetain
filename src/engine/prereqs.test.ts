import { describe, it, expect } from "vitest";
import { isCompleted, isUnlocked, unmetPrerequisites } from "./prereqs";
import { defaultMemory } from "./scheduler";
import { CONCEPTS } from "../content/concepts";
import type { Concept, ConceptMeta, MemoryState, TrackId } from "../types";

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const meta = (prerequisites: string[]): ConceptMeta => ({
  prerequisites,
  objectives: ["o"],
  difficulty: "foundational",
  runtime: "worker-js",
  tags: ["t"],
});

/** Only the fields the graph reads; the rest of Concept is content the
 * prerequisite logic never touches. */
const concept = (id: string, prerequisites: string[], track: TrackId = "js"): Concept =>
  ({ id, num: id, track, title: id.toUpperCase(), meta: meta(prerequisites) }) as Concept;

const done = (over: Partial<MemoryState> = {}): MemoryState => ({
  ...defaultMemory(),
  reps: 1,
  dueAt: T0,
  ...over,
});

// a → b → c, plus an unrelated root
const CHAIN = [
  concept("a", []),
  concept("b", ["a"]),
  concept("c", ["b"]),
  concept("z", []),
];

describe("isCompleted", () => {
  it("only a pass counts — no record and a zero-rep record both read as not done", () => {
    expect(isCompleted({}, "a")).toBe(false);
    expect(isCompleted({ a: defaultMemory() }, "a")).toBe(false);
    expect(isCompleted({ a: done() }, "a")).toBe(true);
  });
});

describe("unmetPrerequisites", () => {
  it("a root concept is never blocked", () => {
    expect(unmetPrerequisites(CHAIN, CHAIN[0], {})).toEqual([]);
    expect(isUnlocked(CHAIN, CHAIN[0], {})).toBe(true);
  });

  it("reports the whole unmet chain, not just the direct edge", () => {
    const ids = unmetPrerequisites(CHAIN, CHAIN[2], {}).map((c) => c.id);
    expect(ids).toEqual(["a", "b"]); // curriculum order, grandparent included
  });

  it("a completed prerequisite closes its subtree", () => {
    // b is done, so a stops mattering even though it was never touched
    expect(unmetPrerequisites(CHAIN, CHAIN[2], { b: done() })).toEqual([]);
    expect(isUnlocked(CHAIN, CHAIN[2], { b: done() })).toBe(true);
  });

  it("an incomplete direct prerequisite still drags in its own ancestors", () => {
    const ids = unmetPrerequisites(CHAIN, CHAIN[2], { a: done() }).map((c) => c.id);
    expect(ids).toEqual(["b"]);
  });

  it("ignores prerequisite ids that do not resolve instead of throwing", () => {
    const orphan = [concept("x", ["ghost"])];
    expect(unmetPrerequisites(orphan, orphan[0], {})).toEqual([]);
  });

  it("terminates on a cyclic graph — content forbids one, the reader survives it", () => {
    const cycle = [concept("p", ["q"]), concept("q", ["p"])];
    expect(
      unmetPrerequisites(cycle, cycle[0], {})
        .map((c) => c.id)
        .sort(),
    ).toEqual(["p", "q"]);
  });
});

describe("against the shipped curriculum", () => {
  it("every concept with no authored prerequisites is unlocked from scratch", () => {
    const roots = CONCEPTS.filter((c) => c.meta.prerequisites.length === 0);
    expect(roots.length).toBeGreaterThan(0);
    for (const c of roots) expect(isUnlocked(CONCEPTS, c, {})).toBe(true);
  });

  it("every concept with prerequisites is locked from scratch", () => {
    const children = CONCEPTS.filter((c) => c.meta.prerequisites.length > 0);
    expect(children.length).toBeGreaterThan(0);
    for (const c of children) expect(isUnlocked(CONCEPTS, c, {})).toBe(false);
  });

  it("finishing the direct prerequisites unlocks the child", () => {
    const child = CONCEPTS.find((c) => c.meta.prerequisites.length > 0)!;
    const mem: Record<string, MemoryState> = {};
    for (const p of child.meta.prerequisites) mem[p] = done();
    expect(unmetPrerequisites(CONCEPTS, child, mem)).toEqual([]);
  });
});
