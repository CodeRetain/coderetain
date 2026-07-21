import { describe, it, expect } from "vitest";
import {
  DAY,
  defaultMemory,
  statusOf,
  dueList,
  applyIntro,
  applyReviewPass,
  applyLapse,
  nextStreak,
} from "./scheduler";
import type { Concept, MemoryState } from "../types";

// noon so day-boundary math never depends on the machine timezone
const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const mem = (over: Partial<MemoryState> = {}): MemoryState => ({ ...defaultMemory(), ...over });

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
  it("lapse shortens, never resets", () => {
    const { mem: m, outcome } = applyLapse(mem({ stability: 10, reps: 3 }), T0);
    expect(m.stability).toBe(4); // 10*0.4
    expect(m.difficulty).toBe(0.45);
    expect(m.reps).toBe(4);
    expect(m.dueAt).toBe(T0 + DAY);
    expect(outcome.kind).toBe("lapsed");
  });

  it("floors stability at 0.5 and caps difficulty at 1", () => {
    const { mem: m } = applyLapse(mem({ stability: 1, difficulty: 0.95 }), T0);
    expect(m.stability).toBe(0.5);
    expect(m.difficulty).toBe(1);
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

describe("nextStreak", () => {
  const today = Math.floor(T0 / DAY);
  it("same day unchanged, yesterday +1, gap resets", () => {
    expect(nextStreak({ count: 3, last: today }, T0).count).toBe(3);
    expect(nextStreak({ count: 3, last: today - 1 }, T0).count).toBe(4);
    expect(nextStreak({ count: 9, last: today - 3 }, T0).count).toBe(1);
  });
});
