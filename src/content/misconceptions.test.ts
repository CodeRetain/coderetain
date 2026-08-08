import { describe, it, expect } from "vitest";
import { CONCEPTS } from "./concepts";
import { norm } from "./parse";
import { matchMisconception, misconceptionIndex } from "../engine/misconceptions";
import { isEditorItem, type Concept, type Item } from "../types";

// A named misconception is a claim about what a specific wrong answer means, so
// it is exactly the kind of content that rots silently: rename a test, reword an
// option, recalibrate an expected output, and the claim goes on existing while
// matching nothing. These are the guards that make that fail loudly.
//
// The one that matters most is the last: a misconception whose evidence is the
// CORRECT answer would tell someone who got it right that they hold a false
// belief.

const pairs: Array<{ c: Concept; it: Item }> = CONCEPTS.flatMap((c) =>
  [c.intro, ...c.variants].map((it) => ({ c, it })),
);
const withMisconceptions = pairs.filter(({ it }) => (it.misconceptions ?? []).length > 0);

describe("authored misconceptions", () => {
  it("exist — these tests would pass vacuously on content that has none", () => {
    expect(withMisconceptions.length).toBeGreaterThan(0);
  });

  it("only checkpoint items carry them, which is this phase's scope", () => {
    for (const { c, it } of withMisconceptions) {
      expect(
        c.checkpoint || c.sectionCheckpoint,
        `${it.key} names a misconception but ${c.id} is not a checkpoint`,
      ).toBeTruthy();
    }
  });

  it("ids are namespaced, kebab, and mean one thing curriculum-wide", () => {
    const notes = new Map<string, string>();
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        expect(m.id, `${it.key}: '${m.id}'`).toMatch(
          /^[a-z0-9]+\.[a-z0-9]+(-[a-z0-9]+)*$/,
        );
        const seen = notes.get(m.id);
        // the same id may be reused across items — that is how recurrence works
        // — but it has to keep meaning the same thing
        if (seen !== undefined) expect(m.note, `${m.id} says two things`).toBe(seen);
        else notes.set(m.id, m.note);
      }
    }
  });

  it("say what the learner believes and how to correct it, both non-empty", () => {
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        expect(m.note.trim().length, `${m.id} note`).toBeGreaterThan(10);
        expect(m.fix.trim().length, `${m.id} fix`).toBeGreaterThan(20);
      }
    }
  });

  it("every named failing test exists in the item's own suite", () => {
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        if (m.match.kind !== "failing") continue;
        expect(isEditorItem(it), `${it.key} is not graded by tests`).toBe(true);
        const names = isEditorItem(it) ? it.tests.map((t) => t.name) : [];
        for (const t of m.match.tests) {
          expect(
            names,
            `${m.id} names a test '${t}' that ${it.key} does not have`,
          ).toContain(t);
        }
        expect(m.match.tests.length, `${m.id} names no tests`).toBeGreaterThan(0);
      }
    }
  });

  it("every named compare option exists on the item, and is a wrong one", () => {
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        const match = m.match;
        if (match.kind !== "option") continue;
        expect(it.kind, `${it.key} is not a compare item`).toBe("compare");
        if (it.kind !== "compare") continue;
        const opt = it.options.find((o) => o.id === match.optionId);
        expect(
          opt,
          `${m.id} names option '${match.optionId}', absent from ${it.key}`,
        ).toBeDefined();
        expect(opt!.correct, `${m.id} diagnoses the CORRECT option`).toBeFalsy();
      }
    }
  });

  it("no output claim is the item's real answer", () => {
    // The failure this rules out: telling someone who predicted correctly that
    // they hold a false belief.
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        if (m.match.kind !== "output") continue;
        expect(it.kind, `${it.key} is not a predict item`).toBe("predict");
        if (it.kind !== "predict") continue;
        const real = it.expected.map(norm).filter(Boolean);
        const claimed = m.match.lines.map(norm).filter(Boolean);
        expect(
          claimed.join("\n"),
          `${m.id} claims the correct output is a misconception`,
        ).not.toBe(real.join("\n"));
        // and it has to be a plausible near-miss, not a different exercise
        expect(claimed.length, `${m.id} output is empty`).toBeGreaterThan(0);
      }
    }
  });

  it("a correct answer never matches a misconception", () => {
    for (const { it } of withMisconceptions) {
      if (it.kind === "predict") {
        const hit = matchMisconception(it, {
          predicted: it.expected.map(norm).filter(Boolean),
        });
        expect(hit, `${it.key}: the right prediction matched ${hit?.id}`).toBeNull();
      } else if (it.kind === "compare") {
        const right = it.options.find((o) => o.correct);
        const hit = matchMisconception(it, { optionId: right?.id ?? null });
        expect(hit, `${it.key}: the right claim matched ${hit?.id}`).toBeNull();
      } else {
        const allGreen = it.tests.map((t) => ({ name: t.name, pass: true }));
        const hit = matchMisconception(it, { results: allGreen });
        expect(hit, `${it.key}: an all-green suite matched ${hit?.id}`).toBeNull();
      }
    }
  });

  it("the index finds every id, so targeted practice has somewhere to go", () => {
    const index = misconceptionIndex(pairs.map(({ it }) => it));
    for (const { it } of withMisconceptions) {
      for (const m of it.misconceptions ?? []) {
        expect(index.get(m.id)?.itemKeys ?? [], m.id).toContain(it.key);
      }
    }
  });
});
