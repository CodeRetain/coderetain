import { describe, it, expect } from "vitest";
import {
  DURABLE_MIN_REPS,
  DURABLE_STABILITY_DAYS,
  HOLDING_STABILITY_DAYS,
  durableFraction,
  tierOf,
} from "./tiers";
import { statusOf } from "./scheduler";
import type { MemoryState } from "../types";

// One definition of "how well is this held", because it used to be four: the
// durable rule inside statusOf, the number 21 again in the skill map's ring,
// the number 21 again in the session card's copy, and no definition at all of
// the middle tier the cue policy needs.

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({
  stability: 4,
  difficulty: 3.7,
  dueAt: T0 + 4 * 86_400_000,
  lastReview: T0,
  reps: 2,
  lapses: 0,
  vNext: 0,
  ...over,
});

describe("stability tiers", () => {
  it("nothing reviewed is learning — there is no evidence to reduce cues on", () => {
    expect(tierOf(undefined)).toBe("learning");
    expect(tierOf(mem({ reps: 0, stability: 0 }))).toBe("learning");
  });

  it("a short interval is learning, a week is holding", () => {
    expect(tierOf(mem({ stability: HOLDING_STABILITY_DAYS - 0.1 }))).toBe("learning");
    expect(tierOf(mem({ stability: HOLDING_STABILITY_DAYS }))).toBe("holding");
  });

  it("durable needs both the interval and the reps", () => {
    const long = { stability: DURABLE_STABILITY_DAYS + 4 };
    expect(tierOf(mem({ ...long, reps: DURABLE_MIN_REPS }))).toBe("durable");
    // one lucky long interval is not a month of holding it
    expect(tierOf(mem({ ...long, reps: DURABLE_MIN_REPS - 1 }))).toBe("holding");
  });

  it("agrees with statusOf about durable, which is where the rule came from", () => {
    const durable = mem({
      stability: DURABLE_STABILITY_DAYS + 1,
      reps: DURABLE_MIN_REPS,
      lastReview: T0,
      dueAt: T0 + DURABLE_STABILITY_DAYS * 86_400_000,
    });
    expect(tierOf(durable)).toBe("durable");
    expect(statusOf(durable, T0)).toBe("durable");
  });

  it("a durable concept that is overdue is still durably held", () => {
    // statusOf says fragile, correctly: that is about what to do next. The tier
    // is about how well the thing is known, and a month of holding it does not
    // evaporate on the day it comes due.
    const overdue = mem({
      stability: DURABLE_STABILITY_DAYS + 1,
      reps: DURABLE_MIN_REPS,
      lastReview: T0 - 200 * 86_400_000,
      dueAt: T0 - 100 * 86_400_000,
    });
    expect(statusOf(overdue, T0)).toBe("fragile");
    expect(tierOf(overdue)).toBe("durable");
  });

  it("the ring fraction fills toward the durable threshold and clamps", () => {
    expect(durableFraction(0)).toBe(0.05);
    expect(durableFraction(DURABLE_STABILITY_DAYS)).toBe(1);
    expect(durableFraction(DURABLE_STABILITY_DAYS * 10)).toBe(1);
    expect(durableFraction(DURABLE_STABILITY_DAYS / 2)).toBeCloseTo(0.5, 5);
  });
});
