import { describe, expect, it } from "vitest";
import { Again, Easy, Good, Hard } from "./fsrs";
import { gradeOf, gradeReason, isLapse, type GradeSignals } from "./grade";
import type { AssistanceLevel } from "../types";

const ASSISTANCE: AssistanceLevel[] = [
  "none",
  "conceptual_hint",
  "code_hint",
  "solution_revealed",
];

const sig = (over: Partial<GradeSignals> = {}): GradeSignals => ({
  firstAttemptPass: true,
  assistance: "none",
  easy: false,
  ...over,
});

describe("gradeOf", () => {
  it("grades a clean unaided pass Good", () => {
    expect(gradeOf(sig())).toBe(Good);
  });

  it("promotes a clean unaided pass to Easy when rated easy", () => {
    expect(gradeOf(sig({ easy: true }))).toBe(Easy);
  });

  it("grades a conceptual hint Hard — it is still the learner's answer", () => {
    expect(gradeOf(sig({ assistance: "conceptual_hint" }))).toBe(Hard);
  });

  it("grades hint code Again even on a first-attempt pass", () => {
    expect(gradeOf(sig({ assistance: "code_hint" }))).toBe(Again);
  });

  it("grades a revealed solution Again", () => {
    expect(gradeOf(sig({ assistance: "solution_revealed" }))).toBe(Again);
  });

  it("grades failed first attempts Again however it ended", () => {
    expect(gradeOf(sig({ firstAttemptPass: false }))).toBe(Again);
  });

  it("grades an explicit give-up Again", () => {
    expect(gradeOf(sig({ gaveUp: true }))).toBe(Again);
  });
});

describe("the easy rating cannot rescue a session that needed help", () => {
  // This is the property the whole mapping exists to protect. Self-report is
  // allowed to promote Good -> Easy and nothing else; if `easy` ever changes an
  // outcome that involved help or a failure, recall is no longer what is being
  // measured.
  it.each(ASSISTANCE)(
    "assistance=%s: easy changes nothing unless the pass was clean",
    (a) => {
      for (const firstAttemptPass of [true, false]) {
        const plain = gradeOf(sig({ assistance: a, firstAttemptPass, easy: false }));
        const rated = gradeOf(sig({ assistance: a, firstAttemptPass, easy: true }));
        if (a === "none" && firstAttemptPass) {
          expect(plain).toBe(Good);
          expect(rated).toBe(Easy);
        } else {
          expect(rated).toBe(plain);
        }
      }
    },
  );

  it("gaveUp overrides everything, including a rated-easy clean pass", () => {
    expect(gradeOf(sig({ gaveUp: true, easy: true, assistance: "none" }))).toBe(Again);
  });
});

describe("grading is monotone in assistance", () => {
  // More help can never produce a better grade. A reordering of the branches in
  // gradeOf would break this without breaking any single case above.
  it("never grades higher as assistance increases", () => {
    for (const firstAttemptPass of [true, false]) {
      for (const easy of [true, false]) {
        let previous = 5;
        for (const a of ASSISTANCE) {
          const g = gradeOf(sig({ assistance: a, firstAttemptPass, easy }));
          expect(g).toBeLessThanOrEqual(previous);
          previous = g;
        }
      }
    }
  });

  it("never grades a failed first attempt above a passed one", () => {
    for (const a of ASSISTANCE) {
      for (const easy of [true, false]) {
        const passed = gradeOf(sig({ assistance: a, firstAttemptPass: true, easy }));
        const failed = gradeOf(sig({ assistance: a, firstAttemptPass: false, easy }));
        expect(failed).toBeLessThanOrEqual(passed);
      }
    }
  });
});

describe("isLapse", () => {
  it("counts exactly the Again grades", () => {
    expect(isLapse(Again)).toBe(true);
    expect(isLapse(Hard)).toBe(false);
    expect(isLapse(Good)).toBe(false);
    expect(isLapse(Easy)).toBe(false);
  });
});

describe("gradeReason", () => {
  it("gives a distinct reason for each way a session can go", () => {
    const reasons = new Set([
      gradeReason(sig({ gaveUp: true })),
      gradeReason(sig({ assistance: "solution_revealed" })),
      gradeReason(sig({ assistance: "code_hint" })),
      gradeReason(sig({ firstAttemptPass: false })),
      gradeReason(sig({ assistance: "conceptual_hint" })),
      gradeReason(sig()),
      gradeReason(sig({ easy: true })),
    ]);
    expect(reasons.size).toBe(7);
  });

  it("never claims unaided recall when there was assistance", () => {
    for (const a of ASSISTANCE) {
      const text = gradeReason(sig({ assistance: a }));
      if (a !== "none") expect(text).not.toContain("unaided");
    }
  });
});
