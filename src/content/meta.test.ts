import { describe, it, expect } from "vitest";
import { CONCEPTS, CONTENT_VERSION, draftKeyAt, itemVersion } from "./concepts";
import { RUNTIME_BUDGET_MS } from "../sandbox/runtime";

// The metadata layer is content too: prerequisites must resolve, stay inside
// their own track (cross-track prereqs are deliberately not a thing yet), and
// never form a cycle — the fields exist to be trusted by future UI, so they
// are validated like everything else in the registry.

describe("content versioning", () => {
  it("CONTENT_VERSION is a positive integer", () => {
    expect(Number.isInteger(CONTENT_VERSION)).toBe(true);
    expect(CONTENT_VERSION).toBeGreaterThanOrEqual(1);
  });

  it("every item's version reads as a positive integer", () => {
    for (const c of CONCEPTS) {
      for (const it of [c.intro, ...c.variants]) {
        const v = itemVersion(it);
        expect(Number.isInteger(v), `${it.key} version`).toBe(true);
        expect(v).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("v1 drafts keep their launch keys; later revisions move aside", () => {
    // the bare key IS what pre-versioning snapshots stored — changing this
    // orphans every existing draft
    expect(draftKeyAt("closures.intro", 1)).toBe("closures.intro");
    expect(draftKeyAt("closures.intro", 2)).toBe("closures.intro@v2");
    expect(draftKeyAt("closures.intro", 3)).toBe("closures.intro@v3");
  });
});

describe("concept metadata", () => {
  const byId = new Map(CONCEPTS.map((c) => [c.id, c]));

  for (const c of CONCEPTS) {
    it(`${c.id}: complete, and prerequisites resolve in-track`, () => {
      expect(c.meta.objectives.length).toBeGreaterThan(0);
      expect(c.meta.tags.length).toBeGreaterThan(0);
      // exhaustive by construction: RUNTIME_BUDGET_MS is keyed by RuntimeId,
      // so a new runtime lands here without anyone remembering to add it
      expect(Object.keys(RUNTIME_BUDGET_MS)).toContain(c.meta.runtime);
      for (const p of c.meta.prerequisites) {
        expect(p, "a concept cannot require itself").not.toBe(c.id);
        const target = byId.get(p);
        expect(target, `unknown prerequisite "${p}"`).toBeDefined();
        expect(target!.track, `cross-track prerequisite "${p}"`).toBe(c.track);
      }
    });
  }

  it("the prerequisite graph is acyclic", () => {
    const state = new Map<string, "visiting" | "done">();
    const visit = (id: string, path: string[]) => {
      if (state.get(id) === "done") return;
      expect(state.get(id), `cycle: ${[...path, id].join(" → ")}`).not.toBe("visiting");
      state.set(id, "visiting");
      for (const p of byId.get(id)?.meta.prerequisites ?? []) visit(p, [...path, id]);
      state.set(id, "done");
    };
    for (const c of CONCEPTS) visit(c.id, []);
  });
});
