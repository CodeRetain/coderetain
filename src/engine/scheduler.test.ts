import { describe, it, expect } from "vitest";
import {
  DAY,
  RELEARN_DAYS,
  defaultMemory,
  statusOf,
  dueList,
  applyIntro,
  applyReviewPass,
  applyLapse,
  assistanceOf,
  resolveReview,
  classifyReview,
  localDayNumber,
  nextStreak,
} from "./scheduler";
import type { Concept, Hint, MemoryState } from "../types";

// noon so day-boundary math never depends on the machine timezone
const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({ ...defaultMemory(), ...over });

const hint = (hasCode: boolean): Hint => ({
  label: "h",
  paras: [],
  code: hasCode ? "x()" : null,
  hasCode,
});
// the shipped ladder: nudge, approach, solution-with-code
const LADDER = [hint(false), hint(false), hint(true)];

describe("statusOf", () => {
  it("new until the first pass", () => {
    expect(statusOf(undefined, T0)).toBe("new");
    expect(statusOf(mem(), T0)).toBe("new");
  });

  it("checks fragile before durable — an overdue durable reads fragile", () => {
    const m = mem({ stability: 30, reps: 5, dueAt: T0 });
    expect(statusOf(m, T0)).toBe("durable");
    expect(statusOf(m, T0 + 16 * DAY)).toBe("fragile"); // >50% of 30d overdue
  });
});

describe("applyIntro", () => {
  it("reps=1, stability=1, due tomorrow", () => {
    const { mem: m, outcome } = applyIntro(mem(), T0);
    expect(m).toMatchObject({ reps: 1, stability: 1, dueAt: T0 + DAY });
    expect(outcome.kind).toBe("learned");
  });
});

describe("applyReviewPass", () => {
  it("hard: 1.0d → 2.1d, reps+1, vNext increments", () => {
    const { mem: m, outcome } = applyReviewPass(mem({ reps: 1 }), { easy: false, now: T0 });
    expect(m.stability).toBe(2.1); // 1*(2.2-0.09)=2.11 → 2.1
    expect(m.reps).toBe(2);
    expect(m.vNext).toBe(1);
    expect(outcome.gain).toBe("+1.1d");
  });

  it("easy stacks an extra ×1.3", () => {
    const { mem: m } = applyReviewPass(mem({ reps: 1, vNext: 1 }), { easy: true, now: T0 });
    expect(m.stability).toBe(2.7); // 2.11*1.3=2.743 → 2.7
    expect(m.vNext).toBe(2);
  });
});

describe("applyLapse", () => {
  it("lapse shortens, never resets — and flags the concept for relearning", () => {
    const { mem: m, outcome } = applyLapse(mem({ stability: 10, reps: 3 }), T0);
    expect(m.stability).toBe(4); // 10*0.4
    expect(m.difficulty).toBe(0.45);
    expect(m.reps).toBe(4);
    expect(m.dueAt).toBe(T0 + DAY);
    expect(m.relearn).toBe(true);
    expect(outcome.kind).toBe("lapsed");
  });

  it("floors stability at 0.5 and caps difficulty at 1", () => {
    const { mem: m } = applyLapse(mem({ stability: 1, difficulty: 0.95 }), T0);
    expect(m.stability).toBe(0.5);
    expect(m.difficulty).toBe(1);
  });
});

describe("assistanceOf", () => {
  it("derives the level from what the ladder actually revealed", () => {
    expect(assistanceOf(LADDER, 0)).toBe("none");
    expect(assistanceOf(LADDER, 1)).toBe("conceptual_hint");
    expect(assistanceOf(LADDER, 2)).toBe("conceptual_hint");
    expect(assistanceOf(LADDER, 3)).toBe("solution_revealed");
  });

  it("a revealed mid-tier that carries code reads as a code hint", () => {
    const withCode = [hint(false), hint(true), hint(true)];
    expect(assistanceOf(withCode, 2)).toBe("code_hint");
    expect(assistanceOf(withCode, 1)).toBe("conceptual_hint");
  });

  it("no hints defined means none, whatever the tier says", () => {
    expect(assistanceOf([], 2)).toBe("none");
  });
});

describe("resolveReview", () => {
  const sig = (over: Partial<Parameters<typeof resolveReview>[1]> = {}) => ({
    firstAttemptPass: true,
    assistance: "none" as const,
    easy: false,
    now: T0,
    ...over,
  });

  it("unassisted first-attempt pass keeps the full growth model", () => {
    const independent = resolveReview(mem({ stability: 10, reps: 3 }), sig({ easy: true }));
    const direct = applyReviewPass(mem({ stability: 10, reps: 3 }), { easy: true, now: T0 });
    expect(independent.mem).toEqual(direct.mem);
    expect(independent.outcome.kind).toBe("reviewPass");
  });

  it("solution revealed + felt easy does NOT get the long interval", () => {
    const m = mem({ stability: 10, reps: 3 });
    const gamed = resolveReview(m, sig({ assistance: "solution_revealed", easy: true }));
    const honest = applyReviewPass(m, { easy: true, now: T0 });
    // the exploit interval would have been ~27d; the relearn interval is 1d
    expect(honest.mem.dueAt).toBe(T0 + 27.4 * DAY);
    expect(gamed.mem.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
    expect(gamed.mem.stability).toBe(4); // scheduled as a lapse: 10*0.4
    expect(gamed.mem.lapses).toBe(1);
    expect(gamed.outcome.kind).toBe("relearned");
  });

  it("the felt rating cannot move any assisted outcome", () => {
    for (const assistance of ["conceptual_hint", "code_hint", "solution_revealed"] as const) {
      const easy = resolveReview(mem({ stability: 10 }), sig({ assistance, easy: true }));
      const hard = resolveReview(mem({ stability: 10 }), sig({ assistance, easy: false }));
      expect(easy.mem).toEqual(hard.mem);
    }
  });

  it("first-attempt failure schedules the short relearn interval even when rated easy", () => {
    const { mem: m, outcome } = resolveReview(
      mem({ stability: 10, reps: 3 }),
      sig({ firstAttemptPass: false, easy: true }),
    );
    expect(m.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
    expect(m.stability).toBe(10); // recovered in-session: holds, doesn't grow
    expect(m.reps).toBe(4);
    expect(outcome.kind).toBe("relearned");
  });

  it("a conceptual hint on a first-attempt pass earns reduced flat growth", () => {
    const { mem: m, outcome } = resolveReview(
      mem({ stability: 10, reps: 3 }),
      sig({ assistance: "conceptual_hint", easy: true }),
    );
    expect(m.stability).toBe(13); // ×1.3, no easy stacking
    expect(m.dueAt).toBe(T0 + 13 * DAY);
    expect(outcome.kind).toBe("reviewPass");
  });

  it("hint code seen on a first-attempt pass holds stability, due tomorrow", () => {
    const { mem: m } = resolveReview(mem({ stability: 10 }), sig({ assistance: "code_hint" }));
    expect(m.stability).toBe(10);
    expect(m.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
  });

  it("a relearn concept returns to schedule only through corrective success", () => {
    const lapsed = applyLapse(mem({ stability: 10, reps: 3 }), T0).mem;
    expect(lapsed.relearn).toBe(true);

    // revealing the solution does not correct anything: still relearning
    const stillIn = resolveReview(lapsed, sig({ assistance: "solution_revealed", now: T0 + DAY }));
    expect(stillIn.mem.relearn).toBe(true);
    expect(stillIn.mem.dueAt).toBe(T0 + 2 * DAY);
    expect(stillIn.outcome.kind).toBe("relearn");

    // completing it without the solution is the corrective success
    const corrected = resolveReview(stillIn.mem, sig({ firstAttemptPass: false, now: T0 + 2 * DAY }));
    expect(corrected.mem.relearn).toBe(false);
    expect(corrected.outcome.kind).toBe("corrective");
    expect(corrected.mem.dueAt).toBe(T0 + 2 * DAY + 4 * DAY); // rides the shortened stability

    // and only then does normal growth resume
    const next = resolveReview(corrected.mem, sig({ now: T0 + 6 * DAY, easy: false }));
    expect(next.outcome.kind).toBe("reviewPass");
    expect(next.mem.stability).toBeGreaterThan(4);
  });

  it("corrective success never schedules shorter than the relearn floor", () => {
    const m = mem({ stability: 0.5, relearn: true });
    const { mem: out } = resolveReview(m, sig());
    expect(out.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
  });
});

describe("classifyReview", () => {
  const base = { firstAttemptPass: true, assistance: "none" as const };
  it("maps sessions to fixed outcome enums", () => {
    expect(classifyReview(base, "reviewPass")).toBe("independent");
    expect(classifyReview({ ...base, firstAttemptPass: false }, "relearned")).toBe("after_errors");
    expect(classifyReview({ ...base, assistance: "conceptual_hint" }, "reviewPass")).toBe("after_conceptual_hint");
    expect(classifyReview({ ...base, assistance: "code_hint" }, "relearned")).toBe("after_code_hint");
    expect(classifyReview({ ...base, assistance: "solution_revealed" }, "relearned")).toBe("solution_revealed");
    expect(classifyReview(base, "lapsed")).toBe("gave_up");
    expect(classifyReview(base, "corrective")).toBe("corrective_success");
    expect(classifyReview({ ...base, assistance: "solution_revealed" }, "relearn")).toBe("relearn_retry");
  });
});

describe("dueList", () => {
  it("returns reps>0 && due, soonest first", () => {
    const concepts = [
      { id: "a" },
      { id: "b" },
      { id: "c" },
    ] as unknown as Concept[];
    const state = {
      a: mem({ reps: 2, dueAt: T0 + 5 * DAY }),
      b: mem({ reps: 2, dueAt: T0 - DAY }),
      c: mem({ reps: 3, dueAt: T0 - 3 * DAY }),
    };
    expect(dueList(concepts, state, T0).map((x) => x.id)).toEqual(["c", "b"]);
  });
});

describe("localDayNumber", () => {
  it("splits days at local midnight, not UTC midnight", () => {
    const lateNight = new Date(2026, 5, 1, 23, 59).getTime();
    const smallHours = new Date(2026, 5, 2, 0, 1).getTime();
    expect(localDayNumber(smallHours) - localDayNumber(lateNight)).toBe(1);
    const dawn = new Date(2026, 5, 1, 0, 1).getTime();
    expect(localDayNumber(dawn)).toBe(localDayNumber(lateNight));
  });
});

describe("nextStreak", () => {
  const today = localDayNumber(T0);
  it("same day unchanged, yesterday +1, gap resets", () => {
    expect(nextStreak({ count: 3, last: today }, T0).count).toBe(3);
    expect(nextStreak({ count: 3, last: today - 1 }, T0).count).toBe(4);
    expect(nextStreak({ count: 9, last: today - 3 }, T0).count).toBe(1);
  });

  it("an 11:59pm review then a 00:01am review is a 2-day streak", () => {
    const lateNight = new Date(2026, 5, 1, 23, 59).getTime();
    const smallHours = new Date(2026, 5, 2, 0, 1).getTime();
    const s1 = nextStreak({ count: 0, last: null }, lateNight);
    expect(s1.count).toBe(1);
    expect(nextStreak(s1, smallHours).count).toBe(2);
  });
});
