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
  dueDayMissed,
  nextStreak,
} from "./scheduler";
import type { Concept, Hint, MemoryState, ReviewRecord } from "../types";

// noon so day-boundary math never depends on the machine timezone
const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  ...defaultMemory(),
  ...over,
});

/**
 * A concept with real FSRS quantities behind it, reviewed `sinceDays` ago.
 *
 * `defaultMemory` is the never-reviewed sentinel (stability and difficulty both
 * 0), which the scheduler correctly treats as a first exposure. Any test about
 * *review* behaviour has to supply a genuine prior state or it is quietly
 * testing the intro path instead.
 */
const reviewed = (
  over: Partial<MemoryState> & { sinceDays?: number } = {},
): MemoryState => {
  const { sinceDays = 0, ...rest } = over;
  const stability = rest.stability ?? 10;
  return {
    ...defaultMemory(),
    stability,
    difficulty: 5,
    reps: 3,
    lastReview: T0 - sinceDays * DAY,
    dueAt: T0 - sinceDays * DAY + stability * DAY,
    ...rest,
  };
};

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

  it("checks fragile before durable — a long-overdue durable reads fragile", () => {
    const m = reviewed({ stability: 30, reps: 5 });
    expect(statusOf(m, T0)).toBe("durable");
    // R falls under 0.85 at roughly 1.9x stability elapsed
    expect(statusOf(m, T0 + 60 * DAY)).toBe("fragile");
  });

  it("does not call a concept fragile the moment it ticks past due", () => {
    // The whole argument for a recall curve over a lateness ratio: a 30-day
    // concept one day late is still about a 90% recall, not a crisis.
    const m = reviewed({ stability: 30, reps: 5 });
    expect(statusOf(m, T0 + 31 * DAY)).toBe("durable");
  });

  it("falls back to learning when a record has no usable fsrs state", () => {
    // reps > 0 but zeroed quantities — a shape only a corrupt or partly
    // migrated record can have. It must not throw and must not read durable.
    expect(statusOf(mem({ reps: 3, stability: 0, difficulty: 0 }), T0)).toBe("learning");
  });
});

describe("applyIntro", () => {
  it("starts the schedule from FSRS's fitted initial stability", () => {
    const { mem: m, outcome } = applyIntro(mem(), T0);
    expect(m.reps).toBe(1);
    expect(m.lastReview).toBe(T0);
    expect(outcome.kind).toBe("learned");
    // ~2.3d for a Good first exposure, so the first review lands on day two.
    // The old model hard-coded 1 day; that was a guess, this is fitted.
    expect(m.stability).toBeGreaterThan(2);
    expect(m.stability).toBeLessThan(3);
    expect(m.dueAt).toBe(T0 + 2 * DAY);
  });

  it("stamps updatedAt so a second tab can tell which state is newer", () => {
    expect(applyIntro(mem(), T0).mem.updatedAt).toBe(T0);
  });
});

describe("applyReviewPass", () => {
  it("grows stability and advances reps and vNext", () => {
    const before = reviewed({ stability: 10, sinceDays: 10 });
    const { mem: m, outcome } = applyReviewPass(before, { easy: false, now: T0 });
    expect(m.stability).toBeGreaterThan(before.stability);
    expect(m.reps).toBe(before.reps + 1);
    expect(m.vNext).toBe(before.vNext + 1);
    expect(m.dueAt).toBe(T0 + Math.round(m.stability) * DAY);
    expect(outcome.gain).toMatch(/^\+\d/);
  });

  it("rates easy above hard, at the same elapsed time", () => {
    const before = reviewed({ stability: 10, sinceDays: 10 });
    const easy = applyReviewPass(before, { easy: true, now: T0 }).mem;
    const good = applyReviewPass(before, { easy: false, now: T0 }).mem;
    expect(easy.stability).toBeGreaterThan(good.stability);
    expect(easy.difficulty).toBeLessThan(good.difficulty);
  });

  it("rewards a review that was nearly forgotten over one done immediately", () => {
    // The spacing argument, as an assertion. Recalling something at the edge of
    // forgetting teaches the schedule more than recalling it the same week.
    const soon = applyReviewPass(reviewed({ stability: 10, sinceDays: 2 }), {
      easy: false,
      now: T0,
    }).mem;
    const late = applyReviewPass(reviewed({ stability: 10, sinceDays: 18 }), {
      easy: false,
      now: T0,
    }).mem;
    expect(late.stability).toBeGreaterThan(soon.stability);
  });
});

describe("applyLapse", () => {
  it("shortens without resetting, and flags the concept for relearning", () => {
    const before = reviewed({ stability: 10, sinceDays: 10 });
    const { mem: m, outcome } = applyLapse(before, T0);
    expect(m.stability).toBeLessThan(before.stability);
    expect(m.stability).toBeGreaterThan(0);
    expect(m.difficulty).toBeGreaterThan(before.difficulty);
    expect(m.reps).toBe(before.reps + 1);
    expect(m.lapses).toBe(before.lapses + 1);
    expect(m.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
    expect(m.relearn).toBe(true);
    expect(outcome.kind).toBe("lapsed");
  });

  it("leaves a well-established concept more to stand on than a shaky one", () => {
    // The reason for moving off the flat x0.4: losing a concept you have held
    // for a year says less than losing one you learned last week, so it comes
    // back with more stability intact.
    //
    // Note this is an absolute claim, not a proportional one. Post-lapse
    // stability goes as (s+1)^w13 with w13 well under 1, so the *fraction*
    // retained actually falls as stability rises — the 200-day concept keeps
    // ~2.4% of its stability where the 3-day one keeps ~23%. Days retained is
    // the quantity that matters for scheduling, and it is the one that behaves.
    const established = applyLapse(reviewed({ stability: 200, sinceDays: 200 }), T0).mem;
    const shaky = applyLapse(reviewed({ stability: 3, sinceDays: 3 }), T0).mem;
    expect(established.stability).toBeGreaterThan(shaky.stability);
  });

  it("keeps difficulty inside the FSRS 1-10 range under repeated lapses", () => {
    let m = reviewed({ stability: 10, sinceDays: 10 });
    for (let i = 0; i < 30; i++) {
      m = applyLapse({ ...m, lastReview: T0 - DAY }, T0).mem;
      expect(m.difficulty).toBeGreaterThanOrEqual(1);
      expect(m.difficulty).toBeLessThanOrEqual(10);
      expect(m.stability).toBeGreaterThan(0);
    }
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

  it("unassisted first-attempt pass takes the plain pass path", () => {
    const before = reviewed({ sinceDays: 10 });
    const independent = resolveReview(before, sig({ easy: true }));
    const direct = applyReviewPass(before, { easy: true, now: T0 });
    expect(independent.mem).toEqual(direct.mem);
    expect(independent.outcome.kind).toBe("reviewPass");
  });

  it("solution revealed + felt easy does NOT get the long interval", () => {
    // The exploit this scheduler exists to refuse: read the answer, click easy,
    // buy a month. It is graded Again like any other failure to recall.
    const before = reviewed({ sinceDays: 10 });
    const gamed = resolveReview(
      before,
      sig({ assistance: "solution_revealed", easy: true }),
    );
    const honest = applyReviewPass(before, { easy: true, now: T0 });
    expect(honest.mem.dueAt).toBeGreaterThan(T0 + 20 * DAY);
    expect(gamed.mem.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
    expect(gamed.mem.stability).toBeLessThan(before.stability);
    expect(gamed.mem.lapses).toBe(before.lapses + 1);
    expect(gamed.outcome.kind).toBe("relearned");
  });

  it("the felt rating cannot move any assisted outcome", () => {
    for (const assistance of [
      "conceptual_hint",
      "code_hint",
      "solution_revealed",
    ] as const) {
      const before = reviewed({ sinceDays: 10 });
      const easy = resolveReview(before, sig({ assistance, easy: true }));
      const hard = resolveReview(before, sig({ assistance, easy: false }));
      expect(easy.mem).toEqual(hard.mem);
    }
  });

  it("first-attempt failure schedules the short relearn interval even when rated easy", () => {
    const before = reviewed({ sinceDays: 10 });
    const { mem: m, outcome } = resolveReview(
      before,
      sig({ firstAttemptPass: false, easy: true }),
    );
    expect(m.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
    expect(m.stability).toBeLessThan(before.stability);
    expect(m.reps).toBe(before.reps + 1);
    expect(outcome.kind).toBe("relearned");
  });

  it("a conceptual hint grows the interval, but less than unaided recall", () => {
    const before = reviewed({ sinceDays: 10 });
    const hinted = resolveReview(
      before,
      sig({ assistance: "conceptual_hint", easy: true }),
    );
    const unaided = resolveReview(before, sig({ easy: false }));
    expect(hinted.outcome.kind).toBe("reviewPass");
    expect(hinted.mem.stability).toBeGreaterThan(before.stability);
    expect(hinted.mem.stability).toBeLessThan(unaided.mem.stability);
    expect(hinted.mem.difficulty).toBeGreaterThan(unaided.mem.difficulty);
  });

  it("hint code seen on a first-attempt pass is a lapse, due tomorrow", () => {
    const before = reviewed({ sinceDays: 10 });
    const { mem: m } = resolveReview(before, sig({ assistance: "code_hint" }));
    expect(m.stability).toBeLessThan(before.stability);
    expect(m.dueAt).toBe(T0 + RELEARN_DAYS * DAY);
  });

  it("orders every outcome by how much help it took", () => {
    // One assertion for the property the whole mapping serves. Any reordering
    // of the branches in resolveReview breaks this even if each case still
    // passes on its own.
    const before = reviewed({ sinceDays: 10 });
    const at = (over: Parameters<typeof sig>[0]) =>
      resolveReview(before, sig(over)).mem.stability;
    const easyPass = at({ easy: true });
    const goodPass = at({});
    const hinted = at({ assistance: "conceptual_hint" });
    const codeHint = at({ assistance: "code_hint" });
    const revealed = at({ assistance: "solution_revealed" });
    expect(easyPass).toBeGreaterThan(goodPass);
    expect(goodPass).toBeGreaterThan(hinted);
    expect(hinted).toBeGreaterThan(codeHint);
    expect(codeHint).toBeGreaterThanOrEqual(revealed);
  });

  it("a relearn concept returns to schedule only through corrective success", () => {
    const lapsed = applyLapse(reviewed({ sinceDays: 10 }), T0).mem;
    expect(lapsed.relearn).toBe(true);

    // revealing the solution does not correct anything: still relearning
    const stillIn = resolveReview(
      lapsed,
      sig({ assistance: "solution_revealed", now: T0 + DAY }),
    );
    expect(stillIn.mem.relearn).toBe(true);
    expect(stillIn.mem.dueAt).toBe(T0 + 2 * DAY);
    expect(stillIn.outcome.kind).toBe("relearn");

    // completing it without the solution is the corrective success
    const corrected = resolveReview(
      stillIn.mem,
      sig({ firstAttemptPass: true, now: T0 + 2 * DAY }),
    );
    expect(corrected.mem.relearn).toBe(false);
    expect(corrected.outcome.kind).toBe("corrective");
    // At the floor, and legitimately so: two failures in a row have taken
    // stability under a day, so "back on the schedule" means back on a one-day
    // schedule. Being released from relearning is the outcome under test here,
    // not the size of the interval.
    expect(corrected.mem.dueAt).toBeGreaterThanOrEqual(T0 + 2 * DAY + RELEARN_DAYS * DAY);

    // and only then does normal growth resume
    const next = resolveReview(corrected.mem, sig({ now: T0 + 20 * DAY, easy: false }));
    expect(next.outcome.kind).toBe("reviewPass");
    expect(next.mem.stability).toBeGreaterThan(corrected.mem.stability);
  });

  it("a failed attempt during relearning keeps the concept in relearning", () => {
    const lapsed = applyLapse(reviewed({ sinceDays: 10 }), T0).mem;
    const retried = resolveReview(
      lapsed,
      sig({ firstAttemptPass: false, now: T0 + DAY }),
    );
    expect(retried.mem.relearn).toBe(true);
    expect(retried.outcome.kind).toBe("relearn");
  });

  it("corrective success never schedules shorter than the relearn floor", () => {
    const m = reviewed({ stability: 0.5, relearn: true, sinceDays: 1 });
    const { mem: out } = resolveReview(m, sig());
    expect(out.dueAt).toBeGreaterThanOrEqual(T0 + RELEARN_DAYS * DAY);
  });

  it("stamps updatedAt on every path", () => {
    const before = reviewed({ sinceDays: 10 });
    for (const assistance of [
      "none",
      "conceptual_hint",
      "code_hint",
      "solution_revealed",
    ] as const) {
      expect(resolveReview(before, sig({ assistance })).mem.updatedAt).toBe(T0);
    }
    expect(applyLapse(before, T0).mem.updatedAt).toBe(T0);
  });
});

describe("classifyReview", () => {
  const base = { firstAttemptPass: true, assistance: "none" as const };
  it("maps sessions to fixed outcome enums", () => {
    expect(classifyReview(base, "reviewPass")).toBe("independent");
    expect(classifyReview({ ...base, firstAttemptPass: false }, "relearned")).toBe(
      "after_errors",
    );
    expect(classifyReview({ ...base, assistance: "conceptual_hint" }, "reviewPass")).toBe(
      "after_conceptual_hint",
    );
    expect(classifyReview({ ...base, assistance: "code_hint" }, "relearned")).toBe(
      "after_code_hint",
    );
    expect(
      classifyReview({ ...base, assistance: "solution_revealed" }, "relearned"),
    ).toBe("solution_revealed");
    expect(classifyReview(base, "lapsed")).toBe("gave_up");
    expect(classifyReview(base, "corrective")).toBe("corrective_success");
    expect(classifyReview({ ...base, assistance: "solution_revealed" }, "relearn")).toBe(
      "relearn_retry",
    );
  });
});

describe("dueList", () => {
  it("returns reps>0 && due, soonest first", () => {
    const concepts = [{ id: "a" }, { id: "b" }, { id: "c" }] as unknown as Concept[];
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

// D13: a streak day exists only when something was due. `today` below is
// always T0's local day; `dayTs` turns a day number back into a real
// timestamp landing on it, for building mem/log fixtures.
describe("nextStreak", () => {
  const today = localDayNumber(T0);
  const dayTs = (day: number) => T0 - (today - day) * DAY;
  const noneDue: Record<string, MemoryState> = {};
  const dueOn = (day: number): Record<string, MemoryState> => ({
    x: mem({ reps: 1, dueAt: dayTs(day) }),
  });

  it("same day is a no-op; a due day right after maintains the streak", () => {
    expect(nextStreak({ count: 3, last: today }, dueOn(today), [], T0)).toEqual({
      count: 3,
      last: today,
    });
    expect(nextStreak({ count: 3, last: today - 1 }, dueOn(today), [], T0)).toEqual({
      count: 4,
      last: today,
    });
  });

  it("a gap with nothing ever due is neutral — it neither extends nor breaks", () => {
    expect(nextStreak({ count: 5, last: today - 3 }, noneDue, [], T0)).toEqual({
      count: 5,
      last: today,
    });
  });

  it("a due day that passes with zero completed reviews resets the streak", () => {
    // still sitting due since today-2, discovered only now while grading today
    expect(nextStreak({ count: 9, last: today - 3 }, dueOn(today - 2), [], T0)).toEqual({
      count: 1,
      last: today,
    });
  });

  it("the first-ever review starts the streak at 1 with nothing yet due", () => {
    expect(nextStreak({ count: 0, last: null }, noneDue, [], T0)).toEqual({
      count: 1,
      last: today,
    });
  });

  it("a streak earned under the old any-gap-resets rule survives the swap: a neutral gap carries it forward rather than resetting it", () => {
    const old = { count: 12, last: today - 5 };
    expect(nextStreak(old, noneDue, [], T0)).toEqual({ count: 12, last: today });
  });

  it("an 11:59pm review then a 00:01am review is a 2-day streak", () => {
    const lateNight = new Date(2026, 5, 1, 23, 59).getTime();
    const smallHours = new Date(2026, 5, 2, 0, 1).getTime();
    const s1 = nextStreak({ count: 0, last: null }, noneDue, [], lateNight);
    expect(s1.count).toBe(1);
    const dueSecondDay = { x: mem({ reps: 1, dueAt: smallHours }) };
    expect(nextStreak(s1, dueSecondDay, [], smallHours).count).toBe(2);
  });
});

describe("dueDayMissed", () => {
  const today = localDayNumber(T0);
  const dayTs = (day: number) => T0 - (today - day) * DAY;
  const dueOn = (day: number): Record<string, MemoryState> => ({
    x: mem({ reps: 1, dueAt: dayTs(day) }),
  });

  it("is false with no prior streak to have broken", () => {
    expect(dueDayMissed(dueOn(today - 1), [], null, today)).toBe(false);
  });

  it("is true for an interior day that was due and logged no review", () => {
    expect(dueDayMissed(dueOn(today - 1), [], today - 2, today)).toBe(true);
  });

  it("a completed review that day satisfies it, even for a concept that stays overdue", () => {
    // x became due on today-1 and is still sitting unreviewed right now —
    // the day is still covered, because something was completed on it. The
    // streak asks for daily engagement, not a cleared backlog.
    const log: ReviewRecord[] = [
      {
        ts: dayTs(today - 1),
        conceptId: "y",
        variantId: "y.v1",
        firstAttemptResult: "pass",
        attempts: 1,
        assistanceLevel: "none",
        rating: "easy",
        elapsedMs: 1,
        scheduledIntervalDays: 1,
        actualDelayDays: 0,
      },
    ];
    expect(dueDayMissed(dueOn(today - 1), log, today - 2, today)).toBe(false);
  });
});
