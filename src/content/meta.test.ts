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
import { resolveTopic } from "./topics";
import {
  CUMULATIVE_FLOOR,
  INSTRUCTIONAL_BUCKETS,
  INSTRUCTIONAL_MIX,
  mixBucket,
  type InstructionalBucket,
} from "../../scripts/counts-lib";
import { RUNTIME_BUDGET_MS } from "../sandbox/runtime";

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
  // Two claims, two denominators.
  //
  // The four practice bands are shares of a track's INSTRUCTIONAL items. They
  // used to be shares of every item, cumulative alongside them, and the first
  // section checkpoint proved that wrong: three new assessment items diluted
  // all four practice shares and failed bands describing something the change
  // had not touched. How a track practises is a fact about its lessons.
  //
  // Assessment volume is the second claim and is enforced below rather than as
  // a share: a floor here, at most one checkpoint per section in the section
  // suite, and item counts per checkpoint in the checkpoint suites. A ceiling
  // on the cumulative share would punish exactly the growth this plan wants.
  const TOLERANCE: Record<InstructionalBucket, number> = {
    predict: 0.04,
    fix: 0.04,
    implement: 0.04,
    compare: 0.03,
  };

  const trackItems = (id: string) =>
    CONCEPTS.filter((c) => c.track === id).flatMap((c) =>
      [c.intro, ...c.variants].map((it) => ({ c, it })),
    );

  for (const t of TRACKS) {
    it(`${t.id}: every practice bucket inside its band`, () => {
      const pairs = trackItems(t.id).filter(
        ({ c, it }) => mixBucket(c, it) !== "cumulative",
      );
      const mix: Record<InstructionalBucket, number> = {
        predict: 0,
        fix: 0,
        implement: 0,
        compare: 0,
      };
      for (const { c, it } of pairs) mix[mixBucket(c, it) as InstructionalBucket] += 1;
      for (const b of INSTRUCTIONAL_BUCKETS) {
        const share = mix[b] / pairs.length;
        const lo = INSTRUCTIONAL_MIX[b] - TOLERANCE[b];
        const hi = INSTRUCTIONAL_MIX[b] + TOLERANCE[b];
        expect(
          share,
          `${t.id} ${b}: ${mix[b]}/${pairs.length} instructional = ${(share * 100).toFixed(1)}% outside ${lo * 100}–${hi * 100}%`,
        ).toBeGreaterThanOrEqual(lo);
        expect(share, `${t.id} ${b} over target band`).toBeLessThanOrEqual(hi);
      }
    });

    it(`${t.id}: enough of the track is cumulative`, () => {
      const all = trackItems(t.id);
      const cumulative = all.filter(({ c, it }) => mixBucket(c, it) === "cumulative");
      const share = cumulative.length / all.length;
      expect(
        share,
        `${t.id} cumulative: ${cumulative.length}/${all.length} = ${(share * 100).toFixed(1)}%, floor ${CUMULATIVE_FLOOR * 100}%`,
      ).toBeGreaterThanOrEqual(CUMULATIVE_FLOOR);
    });

    it(`${t.id}: exactly one checkpoint`, () => {
      expect(CONCEPTS.filter((c) => c.track === t.id && c.checkpoint).length).toBe(1);
    });
  }
});

/**
 * What a checkpoint is for, as tests.
 *
 * A checkpoint is the one thing that measures a whole track, so it has to be
 * reachable only from the whole track and it has to measure everything the
 * track promised. Both were convention before the expansion and neither held:
 * react's checkpoint was gated on four of six concepts and measured two of its
 * four objectives.
 *
 * These landed one track at a time, behind a list, because the contract was
 * red everywhere the day it was written. The list is gone — all four tracks
 * satisfy it, and a fifth cannot arrive without doing the same.
 */
describe("checkpoints carry their track", () => {
  for (const t of TRACKS) {
    const checkpoint = () => CONCEPTS.find((c) => c.track === t.id && c.checkpoint)!;

    it(`${t.id}: the checkpoint is gated on every concept in the track`, () => {
      const own = CONCEPTS.filter((c) => c.track === t.id && !c.checkpoint).map(
        (c) => c.id,
      );
      expect([...checkpoint().meta.prerequisites].sort()).toEqual([...own].sort());
    });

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

    it(`${t.id}: the checkpoint has enough items to mix with, and not more`, () => {
      // Six is where the four tracks are. Ten is the long-run target and is
      // tracked as content work, not as a failing test — but it is the ceiling
      // too: past ten a checkpoint has stopped being a checkpoint and become
      // another lesson, and the cumulative share no longer has a ceiling of its
      // own to say so.
      const n = [checkpoint().intro, ...checkpoint().variants].length;
      expect(n).toBeGreaterThanOrEqual(6);
      expect(
        n,
        `${t.id}: ${n} checkpoint items is a lesson, not a checkpoint`,
      ).toBeLessThanOrEqual(10);
    });

    it(`${t.id}: the checkpoint measures more than any one of its items does`, () => {
      // "Every item spans two concepts" is not mechanically checkable, so this
      // checks the closest thing that is. `assesses` is the authored claim about
      // what an item measures; the union across the checkpoint has to be wider
      // than the widest single item, which fails the moment a checkpoint becomes
      // several copies of the same one-concept exercise.
      const c = checkpoint();
      const items = [c.intro, ...c.variants];
      const union = new Set(items.flatMap((it) => it.assesses ?? []));
      expect(union.size).toBeGreaterThan(
        Math.max(...items.map((it) => (it.assesses ?? []).length)),
      );
    });
  }
});

/**
 * Section checkpoints: the same idea one scale down.
 *
 * A track checkpoint proves the track; a section checkpoint proves a section,
 * which is the unit a learner actually finishes in one sitting. The rules are
 * the track's rules with "track" replaced by "section", and they are enforced
 * rather than conventional for the same reason: the whole value of a checkpoint
 * is that you cannot reach it without the thing it is checking.
 *
 * Rollout is gradual on purpose. A section is not required to have one, so a
 * track can grow them a section at a time; what is not optional is that a
 * section checkpoint which does exist is shaped correctly.
 */
describe("section checkpoints", () => {
  const byId = new Map(CONCEPTS.map((c) => [c.id, c]));

  it("a section checkpoint is never also the track checkpoint", () => {
    // Several tests key off there being exactly one `checkpoint: true` per
    // track. A concept carrying both flags would quietly break that count.
    for (const c of CONCEPTS) {
      expect(
        c.checkpoint && c.sectionCheckpoint,
        `${c.id} claims to be both kinds of checkpoint`,
      ).toBeFalsy();
    }
  });

  for (const t of TRACKS) {
    it(`${t.id}: every section checkpoint closes its own section`, () => {
      t.sections.forEach((section, i) => {
        const marked = section.conceptIds.filter((id) => byId.get(id)?.sectionCheckpoint);
        expect(
          marked.length,
          `section "${section.title}" has ${marked.length} section checkpoints`,
        ).toBeLessThanOrEqual(1);
        if (marked.length === 0) return;

        const last = section.conceptIds[section.conceptIds.length - 1];
        expect(marked[0], `"${section.title}" checkpoint is not its last concept`).toBe(
          last,
        );

        // gated on exactly the rest of its own section: everything it mixes,
        // and nothing it doesn't
        const rest = section.conceptIds.slice(0, -1);
        const c = byId.get(last)!;
        expect([...c.meta.prerequisites].sort()).toEqual([...rest].sort());
        expect(
          rest.length,
          `"${section.title}" has nothing to mix`,
        ).toBeGreaterThanOrEqual(2);

        // it is a checkpoint, so it mixes, so it needs more than one item and
        // each has to say what it measures. The ceiling is the same argument as
        // the track checkpoint's: a section checkpoint that runs to six items
        // is a seventh lesson wearing a checkpoint's name.
        const items = [c.intro, ...c.variants];
        expect(items.length, `${c.id} has too few items to mix`).toBeGreaterThanOrEqual(
          2,
        );
        expect(
          items.length,
          `${c.id} is too long to be a section checkpoint`,
        ).toBeLessThanOrEqual(5);
        for (const it of items) {
          expect(it.assesses ?? [], `${it.key} assesses nothing`).not.toHaveLength(0);
        }

        // the final section belongs to the track checkpoint alone
        expect(
          i,
          `"${section.title}" is the Checkpoint section and holds a section checkpoint`,
        ).toBeLessThan(t.sections.length - 1);
      });
    });

    it(`${t.id}: the Checkpoint section holds the track checkpoint and nothing else`, () => {
      const last = t.sections[t.sections.length - 1];
      expect(last.conceptIds.length).toBe(1);
      expect(byId.get(last.conceptIds[0])!.checkpoint).toBe(true);
    });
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

const tables = CONCEPTS.flatMap((c) =>
  c.lessonBody.flatMap((b, i) =>
    b.kind === "table" ? [{ where: `${c.id}.lesson[${i}]`, b }] : [],
  ),
);
// no lesson may hold a table right now, and an empty suite is an error
describe.runIf(tables.length > 0)("lesson tables", () => {
  it.each(tables)(
    "$where has a caption, headers, and a cell under every header",
    ({ b }) => {
      expect(b.caption?.length, "empty caption").toBeGreaterThan(0);
      expect(b.head.length).toBeGreaterThan(0);
      expect(b.rows.length).toBeGreaterThan(0);
      for (const row of b.rows) expect(row).toHaveLength(b.head.length);
    },
  );
});

describe("lesson scenes", () => {
  for (const c of CONCEPTS) {
    c.lessonBody.forEach((b, i) => {
      if (b.kind !== "scene") return;
      it(`${c.id}: opens the lesson and refers only to its own parts`, () => {
        // LessonView draws the scene above everything else, so only one fits
        expect(i).toBe(0);
        const ids = [...b.items, ...b.wires].map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(b.views.length === 1 || b.views.every((v) => v.name)).toBe(true);
        for (const s of b.views.flatMap((v) => v.steps)) {
          expect(s.note.trim()).not.toBe("");
          for (const id of [...Object.keys(s.set ?? {}), ...(s.lit ?? [])])
            expect(ids, s.note).toContain(id);
        }
        for (const t of b.items.filter((t) => t.kind === "box")) {
          expect(t.x + t.w!, `${t.id} is too far right`).toBeLessThanOrEqual(360);
          expect(t.y + t.h!, `${t.id} is too low`).toBeLessThanOrEqual(b.height);
        }
      });
    });
  }
});

describe("lesson traces", () => {
  const traces = CONCEPTS.flatMap((c) =>
    c.lessonBody.flatMap((b, i) =>
      b.kind === "trace"
        ? [{ where: `${c.id}.lesson[${i}]`, b, react: c.meta.runtime === "react" }]
        : [],
    ),
  );
  it.each(traces)(
    "$where: every step points at something that exists",
    ({ b, react }) => {
      const lanes = new Set(b.lanes.map((l) => l.id));
      const lines = b.code.split("\n");
      let phase = 0;
      const phases = new Set<number>();
      b.steps.forEach((s, i) => {
        expect(s.note.trim(), `step ${i} has no note`).not.toBe("");
        if (s.line !== undefined)
          expect(lines[s.line - 1]?.trim(), `step ${i} is on a blank line`).toBeTruthy();
        if (s.logs) {
          const text = /console\.log\((['"])(.*?)\1/.exec(lines[s.line! - 1]);
          expect(text, `step ${i} logs from a line that logs nothing`).not.toBeNull();
          expect(s.logs[0].startsWith(text![2]), `step ${i} is on another log`).toBe(
            true,
          );
        }
        if (react && s.id?.startsWith("set-"))
          expect(lines[s.line! - 1], `step ${i} queues`).toMatch(
            /\bset(?!Timeout|Interval)[A-Z]\w*\(/,
          );
        expect(s.phase, `step ${i} goes back a phase`).toBeGreaterThanOrEqual(phase);
        phase = s.phase;
        phases.add(phase);
        for (const id of [...Object.keys(s.set ?? {}), ...(s.lit ?? [])])
          expect(lanes, `step ${i}`).toContain(id);
        // a click step needs a later step to go to and a button to click
        if (s.click) {
          expect(i).toBeLessThan(b.steps.length - 1);
          expect(b.lanes.some((l) => l.show === "screen")).toBe(true);
        }
      });
      expect([...phases]).toEqual(b.phases.map((_, i) => i));
    },
  );
});

describe("track syllabus", () => {
  for (const t of TRACKS) {
    it(`${t.id}: has a page-level overview`, () => {
      expect(t.overview.trim().length, "empty overview").toBeGreaterThan(0);
    });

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
// Prose that goes through the content parser (lesson paragraphs, hints,
// instructions) gets its backtick spans turned into code. These fields do
// not: the UI prints them as written — into a card, a heading, a tab title,
// an aria-label. A backtick here reaches the reader as a backtick, which is
// how "`this` & call-sites" sat on a card and in a <title> for months. The
// habit of marking code with backticks is the right one everywhere else, so
// the place to stop it is here rather than in review.
describe("fields printed verbatim carry no markup", () => {
  const offenders = (pairs: [string, string][]): string[] =>
    pairs.filter(([, text]) => text.includes("`")).map(([where]) => where);

  it("concept titles, lesson titles, summaries and objectives", () => {
    const pairs = CONCEPTS.flatMap((c): [string, string][] => [
      [`${c.id}.title`, c.title],
      [`${c.id}.lessonTitle`, c.lessonTitle],
      [`${c.id}.short`, c.short],
      ...c.meta.objectives.map((ob, i): [string, string] => [
        `${c.id}.objectives[${i}]`,
        ob,
      ]),
    ]);
    expect(offenders(pairs)).toEqual([]);
  });

  it("item titles and kind labels", () => {
    const pairs = CONCEPTS.flatMap((c) =>
      [c.intro, ...c.variants].flatMap((it): [string, string][] => [
        [`${it.key}.title`, it.title],
        [`${it.key}.kindLabel`, it.kindLabel],
      ]),
    );
    expect(offenders(pairs)).toEqual([]);
  });

  it("track and section headings", () => {
    const pairs = TRACKS.flatMap((t): [string, string][] => [
      [`${t.id}.label`, t.label],
      [`${t.id}.blurb`, t.blurb],
      ...t.sections.flatMap((sec, i): [string, string][] => [
        [`${t.id}.sections[${i}].title`, sec.title],
        [`${t.id}.sections[${i}].goal`, sec.goal],
      ]),
    ]);
    expect(offenders(pairs)).toEqual([]);
  });
});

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
    for (const { id, label, conceptIds } of topics) {
      expect(id.trim().length, "empty topic id").toBeGreaterThan(0);
      expect(label.trim().length, "empty topic label").toBeGreaterThan(0);
      expect(conceptIds.length, `topic "${id}" lists nothing`).toBeGreaterThan(0);
      expect(new Set(conceptIds).size, `topic "${id}" repeats a concept`).toBe(
        conceptIds.length,
      );
      for (const cid of conceptIds)
        expect(ids.has(cid), `unknown concept "${cid}"`).toBe(true);
    }
    const sorted = [...topics].sort((a, b) => a.label.localeCompare(b.label));
    expect(topics.map((t) => t.label)).toEqual(sorted.map((t) => t.label));
  });

  // Every authored tag and orientation term must resolve through the topic
  // registry (src/content/topics.ts). A string the registry doesn't cover
  // silently vanishes from the index rather than erroring, so this is the one
  // place a forgotten alias or a genuinely new topic gets caught — content
  // cannot mint a near-duplicate of an existing topic without this failing.
  it("resolves every tag and orientation term to a canonical topic", () => {
    const ids = new Set(topicIndex().map((t) => t.id));
    for (const c of CONCEPTS) {
      for (const tag of c.meta.tags) {
        const topic = resolveTopic(tag);
        expect(topic, `tag "${tag}" on ${c.id} has no registry entry`).toBeDefined();
        expect(ids.has(topic!.id), `tag "${tag}" resolved to an unindexed topic`).toBe(
          true,
        );
      }
      for (const { term } of c.orientation.terms) {
        const topic = resolveTopic(term);
        expect(topic, `term "${term}" on ${c.id} has no registry entry`).toBeDefined();
        expect(ids.has(topic!.id), `term "${term}" resolved to an unindexed topic`).toBe(
          true,
        );
      }
    }
  });
});
