import { describe, it, expect } from "vitest";
import { CONCEPTS, CONTENT_VERSION, TRACKS, draftKeyAt, itemVersion } from "./concepts";
import {
  MIX_BUCKETS,
  TARGET_MIX,
  mixBucket,
  type MixBucket,
} from "../../scripts/counts-lib";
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

// The item mix is curriculum, not accident: every track holds the target
// distribution inside explicit tolerance bands, so an authoring session that
// piles onto one bucket fails here instead of quietly skewing what practice
// feels like. Widen a band only as a named decision, never to make a diff fit.
describe("item mix", () => {
  const TOLERANCE: Record<MixBucket, number> = {
    predict: 0.05,
    fix: 0.05,
    implement: 0.05,
    compare: 0.03,
    cumulative: 0.03,
  };

  for (const t of TRACKS) {
    it(`${t.id}: every bucket inside its band`, () => {
      const list = CONCEPTS.filter((c) => c.track === t.id);
      const pairs = list.flatMap((c) =>
        [c.intro, ...c.variants].map((it) => ({ c, it })),
      );
      const mix: Record<MixBucket, number> = {
        predict: 0,
        fix: 0,
        implement: 0,
        compare: 0,
        cumulative: 0,
      };
      for (const { c, it } of pairs) mix[mixBucket(c, it)] += 1;
      for (const b of MIX_BUCKETS) {
        const share = mix[b] / pairs.length;
        const lo = TARGET_MIX[b] - TOLERANCE[b];
        const hi = TARGET_MIX[b] + TOLERANCE[b];
        expect(
          share,
          `${t.id} ${b}: ${mix[b]}/${pairs.length} = ${(share * 100).toFixed(1)}% outside ${lo * 100}–${hi * 100}%`,
        ).toBeGreaterThanOrEqual(lo);
        expect(share, `${t.id} ${b} over target band`).toBeLessThanOrEqual(hi);
      }
    });

    it(`${t.id}: exactly one checkpoint, gated by at least two prerequisites`, () => {
      const cps = CONCEPTS.filter((c) => c.track === t.id && c.checkpoint);
      expect(cps.length).toBe(1);
      expect(cps[0].meta.prerequisites.length).toBeGreaterThanOrEqual(2);
    });
  }
});
