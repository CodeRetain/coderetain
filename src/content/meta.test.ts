import { describe, it, expect } from "vitest";
import {
  CONCEPTS,
  CONTENT_VERSION,
  TRACKS,
  challengeHeading,
  draftKeyAt,
  itemVersion,
  lessonPos,
  objectiveTrack,
  topicIndex,
  trackConcepts,
} from "./concepts";
import {
  MIX_BUCKETS,
  TARGET_MIX,
  mixBucket,
  type MixBucket,
} from "../../scripts/counts-lib";
import { RUNTIME_BUDGET_MS } from "../sandbox/runtime";
import type { TrackId } from "../types";

// The metadata layer is content too: prerequisites must resolve, stay inside
// their own track (gating is per-track, so dependence that crosses a track
// boundary is `recommends` instead), and never form a cycle — the fields are
// rendered now, not someday, so they are validated like everything else in
// the registry.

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
      for (const r of c.meta.recommends ?? []) {
        const target = byId.get(r);
        expect(target, `unknown recommendation "${r}"`).toBeDefined();
        expect(
          target!.track,
          `same-track recommendation "${r}" — in-track dependence gates, so it belongs in prerequisites`,
        ).not.toBe(c.track);
      }
    });
  }

  // The architecture contract nothing checked until now. A prerequisite that
  // comes LATER in its track's syllabus is a lesson taught after the lesson
  // that depends on it: the scheduler would refuse to unlock it, and the track
  // page would show a locked card above the thing locking it. Passes today; it
  // exists so a future section reshuffle cannot introduce it quietly.
  for (const t of TRACKS) {
    it(`${t.id}: every prerequisite is taught before the lesson that needs it`, () => {
      const order = new Map(trackConcepts(t.id).map((c, i) => [c.id, i]));
      for (const c of trackConcepts(t.id)) {
        for (const p of c.meta.prerequisites) {
          expect(
            order.get(p),
            `${t.id} teaches ${c.id} before its prerequisite ${p}`,
          ).toBeLessThan(order.get(c.id)!);
        }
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
  // Cumulative's band is wide on purpose and temporarily. The checkpoint
  // expansion lands one track per branch, so between the first branch and the
  // last there are unexpanded tracks near 9% and expanded ones near 17% in the
  // same curriculum, and both have to be legal. chore/tighten-mix-bands closes
  // it again once all four have landed. Nothing else was widened.
  const TOLERANCE: Record<MixBucket, number> = {
    predict: 0.05,
    fix: 0.05,
    implement: 0.05,
    compare: 0.03,
    cumulative: 0.07,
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

    it(`${t.id}: exactly one checkpoint`, () => {
      expect(CONCEPTS.filter((c) => c.track === t.id && c.checkpoint).length).toBe(1);
    });
  }
});

/**
 * Tracks whose checkpoint now carries the whole track.
 *
 * The two invariants below are the real contract — a checkpoint gated on every
 * concept, assessing every objective — and they are red for a track until its
 * expansion branch has landed. Rather than merge a red gate and fix it later,
 * each expansion branch appends its own track here alongside the content that
 * satisfies it. `chore/tighten-mix-bands` deletes the list once all four are
 * on it and asserts both for every track unconditionally.
 *
 * A track NOT on this list still has to clear the weaker bar underneath: a
 * checkpoint gated on at least two concepts, which is what shipped.
 */
const FULLY_COVERED_TRACKS: TrackId[] = ["js", "react", "vue", "ts"];

describe("checkpoints carry their track", () => {
  for (const t of TRACKS) {
    const checkpoint = () => CONCEPTS.find((c) => c.track === t.id && c.checkpoint)!;
    const covered = FULLY_COVERED_TRACKS.includes(t.id);

    it(`${t.id}: the checkpoint is gated on ${covered ? "every concept" : "at least two"}`, () => {
      const own = CONCEPTS.filter((c) => c.track === t.id && !c.checkpoint).map(
        (c) => c.id,
      );
      const gate = checkpoint().meta.prerequisites;
      if (covered) {
        expect([...gate].sort()).toEqual([...own].sort());
      } else {
        expect(gate.length).toBeGreaterThanOrEqual(2);
      }
    });

    if (covered) {
      it(`${t.id}: every track objective is assessed by a checkpoint item`, () => {
        const c = checkpoint();
        const assessed = new Set(
          [c.intro, ...c.variants].flatMap((it) => it.assesses ?? []),
        );
        for (const o of t.outcomes) {
          expect(
            assessed.has(o.id),
            `${t.id} promises "${o.text}" and no checkpoint item measures it`,
          ).toBe(true);
        }
      });

      it(`${t.id}: the checkpoint has enough items to mix with`, () => {
        const c = checkpoint();
        expect([c.intro, ...c.variants].length).toBeGreaterThanOrEqual(6);
      });

      it(`${t.id}: every checkpoint item spans at least two concepts' worth of work`, () => {
        // Not mechanically checkable, so this checks the closest proxy that is:
        // a checkpoint item is gated behind the whole track, so the thing that
        // must not happen is an item that reads as single-concept practice.
        // `assesses` is the authored claim about breadth; at minimum every item
        // names something, which the objectives suite already requires, and the
        // union has to be wider than any one item.
        const c = checkpoint();
        const items = [c.intro, ...c.variants];
        const union = new Set(items.flatMap((it) => it.assesses ?? []));
        expect(union.size).toBeGreaterThan(
          Math.max(...items.map((it) => (it.assesses ?? []).length)),
        );
      });
    }
  }
});

// The course layer is a contract, not a convention. A track that loses a
// concept out of its syllabus, or starts somewhere gated, or hides a term
// nobody defined, is broken in a way no lesson-level test can see.

// Presence is the compiler's job now that Concept.orientation is required.
// What it can't check is whether the copy is actually there, so that is what
// this asserts: nonempty prose, and no term declared without a definition.
describe("orientation", () => {
  for (const c of CONCEPTS) {
    it(`${c.id}: has an on-ramp above the body`, () => {
      const o = c.orientation;
      expect(o.hook.length, "empty hook").toBeGreaterThan(0);
      expect(o.what.length, "empty what").toBeGreaterThan(0);
      for (const t of o.terms) {
        expect(t.term.trim().length, "empty term").toBeGreaterThan(0);
        expect(t.def.length, `empty definition for "${t.term}"`).toBeGreaterThan(0);
      }
    });
  }
});

describe("track syllabus", () => {
  for (const t of TRACKS) {
    it(`${t.id}: sections cover the track exactly once`, () => {
      const listed = t.sections.flatMap((s) => s.conceptIds);
      const own = CONCEPTS.filter((c) => c.track === t.id).map((c) => c.id);
      expect(new Set(listed).size, `duplicate concept in ${t.id} sections`).toBe(
        listed.length,
      );
      expect([...listed].sort()).toEqual([...own].sort());
      expect(trackConcepts(t.id).map((c) => c.id)).toEqual(listed);
    });

    it(`${t.id}: every section carries a title and a goal`, () => {
      expect(t.sections.length).toBeGreaterThan(0);
      for (const s of t.sections) {
        expect(s.title.trim().length, "untitled section").toBeGreaterThan(0);
        expect(s.goal.trim().length, `no goal on "${s.title}"`).toBeGreaterThan(0);
        expect(s.conceptIds.length, `empty section "${s.title}"`).toBeGreaterThan(0);
      }
    });

    it(`${t.id}: start here is first, and nothing gates it`, () => {
      expect(t.sections[0].conceptIds[0]).toBe(t.startHereId);
      const start = CONCEPTS.find((c) => c.id === t.startHereId);
      expect(start, `unknown startHereId "${t.startHereId}"`).toBeDefined();
      expect(
        start!.meta.prerequisites,
        "the first lesson of a track cannot be locked",
      ).toEqual([]);
    });

    it(`${t.id}: the checkpoint is the whole last section`, () => {
      const last = t.sections[t.sections.length - 1];
      const checkpoints = CONCEPTS.filter((c) => c.track === t.id && c.checkpoint);
      expect(last.conceptIds).toEqual(checkpoints.map((c) => c.id));
      for (const s of t.sections.slice(0, -1)) {
        for (const id of s.conceptIds) {
          expect(
            CONCEPTS.find((c) => c.id === id)!.checkpoint,
            `checkpoint "${id}" is not in the final section`,
          ).toBeUndefined();
        }
      }
    });

    it(`${t.id}: every lesson knows its own position`, () => {
      const list = trackConcepts(t.id);
      list.forEach((c, i) => expect(lessonPos(c)).toEqual({ i: i + 1, n: list.length }));
    });
  }
});

// `num` is a stable internal sort key. It was global, it was never renumbered
// when sections took over display order, and for a while the challenge bar
// rendered it: TypeScript's first lesson opened on a bar reading "19" while
// its own course page said 1 of 6. Nothing may put it back on screen.
describe("the challenge heading", () => {
  for (const t of TRACKS) {
    it(`${t.id}: counts within the track, not across the curriculum`, () => {
      trackConcepts(t.id).forEach((c, i) => {
        const want = String(i + 1).padStart(2, "0");
        expect(challengeHeading(c)).toBe(`${want} · ${c.title}`);
      });
    });
  }

  it("the first lesson of every track reads 01", () => {
    for (const t of TRACKS) {
      const first = trackConcepts(t.id)[0];
      expect(challengeHeading(first).startsWith("01 · "), `${t.id} opens on 01`).toBe(
        true,
      );
    }
    // the one that used to read "19"
    expect(challengeHeading(CONCEPTS.find((c) => c.id === "t-narrow")!)).toMatch(
      /^01 · /,
    );
  });

  it("says something num does not, so the two cannot be swapped by accident", () => {
    // If every heading happened to equal its concept's num, the test above
    // would pass with the old code still in place. It doesn't: num is global
    // and never renumbered, syllabus position restarts at 1 per track.
    const disagree = CONCEPTS.filter(
      (c) => c.num !== String(lessonPos(c).i).padStart(2, "0"),
    );
    expect(disagree.length).toBeGreaterThan(0);
  });
});

// Track objectives are addressable so that "this track promises X" and
// "something measures X" can be the same question. What is checked here is
// that the addresses resolve and that checkpoint items carry one.
//
// NOT checked here: that every objective is assessed by something. That is
// the invariant worth having and it is red for all four tracks today — react
// promises "choose local, state or ref on purpose" and "make memoization
// actually memoize" and its checkpoint is not even gated on r-ref or r-memo.
// It lands per track alongside the content that satisfies it, so the gate
// stays green at every merge.
describe("track objectives", () => {
  const ids = new Set(TRACKS.flatMap((t) => t.outcomes.map((o) => o.id)));

  it("every id is <trackId>.<slug> and unique across the curriculum", () => {
    const seen = new Set<string>();
    for (const t of TRACKS) {
      for (const o of t.outcomes) {
        expect(o.id, `"${o.id}" is not ${t.id}.<slug>`).toMatch(
          new RegExp(`^${t.id}\\.[a-z0-9]+(-[a-z0-9]+)*$`),
        );
        expect(o.text.trim().length, `${o.id} has no text`).toBeGreaterThan(0);
        expect(seen.has(o.id), `duplicate objective id "${o.id}"`).toBe(false);
        seen.add(o.id);
        expect(objectiveTrack(o.id)).toBe(t.id);
      }
    }
    expect(seen.size).toBe(ids.size);
  });

  it("every track promises something", () => {
    for (const t of TRACKS) expect(t.outcomes.length, `${t.id}`).toBeGreaterThan(0);
  });

  it("every assesses entry resolves to an objective of the item's own track", () => {
    for (const c of CONCEPTS) {
      for (const it of [c.intro, ...c.variants]) {
        for (const id of it.assesses ?? []) {
          expect(ids.has(id), `${it.key} assesses unknown objective "${id}"`).toBe(true);
          expect(
            objectiveTrack(id),
            `${it.key} is a ${c.track} item assessing a ${objectiveTrack(id)} objective`,
          ).toBe(c.track);
        }
      }
    }
  });

  it("every checkpoint item names at least one objective it measures", () => {
    for (const c of CONCEPTS.filter((x) => x.checkpoint)) {
      for (const it of [c.intro, ...c.variants]) {
        expect(it.assesses ?? [], `${it.key} assesses nothing`).not.toHaveLength(0);
      }
    }
  });

  it("no item lists the same objective twice", () => {
    for (const c of CONCEPTS) {
      for (const it of [c.intro, ...c.variants]) {
        const a = it.assesses ?? [];
        expect(new Set(a).size, `${it.key} repeats an objective`).toBe(a.length);
      }
    }
  });
});

describe("topic index", () => {
  it("is alphabetized and resolves", () => {
    const topics = topicIndex();
    expect(topics.length).toBeGreaterThan(0);
    const ids = new Set(CONCEPTS.map((c) => c.id));
    for (const { topic, conceptIds } of topics) {
      expect(topic.trim().length, "empty topic").toBeGreaterThan(0);
      expect(conceptIds.length, `topic "${topic}" lists nothing`).toBeGreaterThan(0);
      expect(new Set(conceptIds).size, `topic "${topic}" repeats a concept`).toBe(
        conceptIds.length,
      );
      for (const id of conceptIds)
        expect(ids.has(id), `unknown concept "${id}"`).toBe(true);
    }
    const sorted = [...topics].sort((a, b) => a.topic.localeCompare(b.topic));
    expect(topics.map((t) => t.topic)).toEqual(sorted.map((t) => t.topic));
  });

  it("covers every tag in the curriculum", () => {
    const topics = new Set(topicIndex().map((t) => t.topic));
    for (const c of CONCEPTS) {
      for (const tag of c.meta.tags)
        expect(topics.has(tag), `tag "${tag}" missing`).toBe(true);
    }
  });
});
