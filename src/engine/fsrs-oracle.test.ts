import { describe, expect, it } from "vitest";
import { FSRSAlgorithm, generatorParameters, Rating } from "ts-fsrs";
import {
  Again,
  Easy,
  FSRS6_W,
  Good,
  Hard,
  initDifficulty,
  initStability,
  intervalDays,
  nextDifficulty,
  nextForgetStability,
  nextRecallStability,
  nextShortTermStability,
  nextState,
  retrievability,
  S_MIN,
  type Grade,
} from "./fsrs";

// This file is the reason engine/fsrs.ts is allowed to exist as a hand-rolled
// implementation rather than a dependency.
//
// `ts-fsrs` is a devDependency. It never reaches the bundle — nothing under
// src/ imports it outside this file, which src/engine/fsrs-bundle.test.ts
// asserts. Here it serves one purpose: to be the reference our arithmetic is
// checked against, function by function, across the whole state space rather
// than at a handful of hand-picked points.
//
// If FSRS-6 changes upstream, or if `ts-fsrs` is bumped to a version whose
// defaults differ, this file fails loudly and the weights in fsrs.ts get
// revisited. That is the intended behaviour, not a maintenance burden.

const params = generatorParameters({});
const ref = new FSRSAlgorithm(params);

/** Deterministic PRNG, so a failure reproduces exactly instead of appearing
 * once in CI and never again. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRADES: Grade[] = [Again, Hard, Good, Easy];
const REF_GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const;

/** Exact agreement. Both sides round to 8 decimals at every step, so anything
 * looser would let a genuine divergence hide under the tolerance. */
const EXACT = 1e-9;

describe("the weights match the reference build", () => {
  it("uses the same FSRS-6 defaults ts-fsrs ships", () => {
    expect(FSRS6_W).toHaveLength(21);
    expect([...FSRS6_W]).toEqual([...params.w]);
  });
});

describe("initial state, every grade", () => {
  it.each(GRADES)("initStability(%i) matches", (g) => {
    expect(initStability(FSRS6_W, g)).toBeCloseTo(
      ref.init_stability(REF_GRADES[g - 1]),
      9,
    );
  });

  it.each(GRADES)("initDifficulty(%i) matches", (g) => {
    // ts-fsrs clamps at the call site rather than inside init_difficulty, so
    // clamp here too or the comparison is against an intermediate value.
    const want = Math.min(Math.max(ref.init_difficulty(REF_GRADES[g - 1]), 1), 10);
    expect(initDifficulty(FSRS6_W, g)).toBeCloseTo(want, 9);
  });
});

describe("forgetting curve", () => {
  it("agrees across four orders of magnitude of elapsed time and stability", () => {
    const rand = mulberry32(0x5eed);
    for (let i = 0; i < 4000; i++) {
      const t = rand() * 1000;
      const s = S_MIN + rand() * 3000;
      expect(retrievability(FSRS6_W, t, s)).toBeCloseTo(ref.forgetting_curve(t, s), 9);
    }
  });

  it("returns exactly 0.9 when elapsed time equals stability", () => {
    // This is what makes "stability" mean what the UI says it means.
    for (const s of [0.5, 1, 7, 30, 365, 3000]) {
      expect(retrievability(FSRS6_W, s, s)).toBeCloseTo(0.9, 8);
    }
  });
});

describe("the three stability updates", () => {
  const rand = mulberry32(0xc0ffee);
  const cases = Array.from({ length: 3000 }, () => ({
    d: 1 + rand() * 9,
    s: S_MIN + rand() * 2000,
    r: rand(),
    g: GRADES[Math.floor(rand() * 4)],
  }));

  it("nextRecallStability agrees", () => {
    for (const { d, s, r, g } of cases) {
      if (g === Again) continue; // not a recall
      expect(nextRecallStability(FSRS6_W, d, s, r, g)).toBeCloseTo(
        ref.next_recall_stability(d, s, r, REF_GRADES[g - 1]),
        9,
      );
    }
  });

  it("nextForgetStability agrees", () => {
    for (const { d, s, r } of cases) {
      expect(nextForgetStability(FSRS6_W, d, s, r)).toBeCloseTo(
        ref.next_forget_stability(d, s, r),
        9,
      );
    }
  });

  it("nextShortTermStability agrees", () => {
    for (const { s, g } of cases) {
      expect(nextShortTermStability(FSRS6_W, s, g)).toBeCloseTo(
        ref.next_short_term_stability(s, REF_GRADES[g - 1]),
        9,
      );
    }
  });
});

describe("difficulty update", () => {
  it("agrees across the full 1-10 range and every grade", () => {
    const rand = mulberry32(0xd1ff);
    for (let i = 0; i < 4000; i++) {
      const d = 1 + rand() * 9;
      const g = GRADES[Math.floor(rand() * 4)];
      expect(nextDifficulty(FSRS6_W, d, g)).toBeCloseTo(
        ref.next_difficulty(d, REF_GRADES[g - 1]),
        9,
      );
    }
  });

  it("stays inside [1, 10] under a long run of one grade", () => {
    // The clamp plus mean reversion should hold difficulty in range no matter
    // how one-sided the history is. A missing clamp escapes here, not in the
    // fuzz above.
    for (const g of GRADES) {
      let d = initDifficulty(FSRS6_W, Good);
      for (let i = 0; i < 500; i++) {
        d = nextDifficulty(FSRS6_W, d, g);
        expect(d).toBeGreaterThanOrEqual(1);
        expect(d).toBeLessThanOrEqual(10);
      }
    }
  });
});

describe("nextState", () => {
  it("agrees on a first review", () => {
    for (const g of GRADES) {
      const mine = nextState(FSRS6_W, null, 0, g);
      const theirs = ref.next_state(null, 0, REF_GRADES[g - 1]);
      expect(mine.stability).toBeCloseTo(theirs.stability, 9);
      expect(mine.difficulty).toBeCloseTo(theirs.difficulty, 9);
    }
  });

  it("agrees on same-day repeats (the short-term path)", () => {
    const rand = mulberry32(0x5a3e);
    for (let i = 0; i < 2000; i++) {
      const prev = { difficulty: 1 + rand() * 9, stability: S_MIN + rand() * 500 };
      const g = GRADES[Math.floor(rand() * 4)];
      const mine = nextState(FSRS6_W, prev, 0, g);
      const theirs = ref.next_state(prev, 0, REF_GRADES[g - 1]);
      expect(mine.stability).toBeCloseTo(theirs.stability, 9);
      expect(mine.difficulty).toBeCloseTo(theirs.difficulty, 9);
    }
  });

  it("agrees on scheduled reviews across elapsed time and grade", () => {
    const rand = mulberry32(0xbeef);
    for (let i = 0; i < 6000; i++) {
      const prev = { difficulty: 1 + rand() * 9, stability: S_MIN + rand() * 2000 };
      const t = 0.0001 + rand() * 900;
      const g = GRADES[Math.floor(rand() * 4)];
      const mine = nextState(FSRS6_W, prev, t, g);
      const theirs = ref.next_state(prev, t, REF_GRADES[g - 1]);
      expect(mine.stability).toBeCloseTo(theirs.stability, 9);
      expect(mine.difficulty).toBeCloseTo(theirs.difficulty, 9);
    }
  });

  it("agrees along realistic multi-year review chains", () => {
    // Per-call agreement can hold while drift accumulates over a long history.
    // Each chain reviews at the scheduled interval, so it walks the state space
    // the way a real learner does rather than uniformly at random.
    const rand = mulberry32(0x1234);
    for (let chain = 0; chain < 200; chain++) {
      let mine = nextState(FSRS6_W, null, 0, GRADES[Math.floor(rand() * 4)]);
      let theirs = ref.next_state(null, 0, REF_GRADES[Math.floor(rand() * 4)]);
      theirs = { stability: mine.stability, difficulty: mine.difficulty };
      for (let step = 0; step < 40; step++) {
        const g = GRADES[Math.floor(rand() * 4)];
        // review somewhere between early and overdue
        const t = Math.max(
          0.5,
          intervalDays(FSRS6_W, mine.stability) * (0.4 + rand() * 1.6),
        );
        mine = nextState(FSRS6_W, mine, t, g);
        theirs = ref.next_state(theirs, t, REF_GRADES[g - 1]);
        expect(mine.stability).toBeCloseTo(theirs.stability, 8);
        expect(mine.difficulty).toBeCloseTo(theirs.difficulty, 8);
      }
    }
  });

  it("keeps stability inside its bounds no matter the history", () => {
    const rand = mulberry32(0x9999);
    let st = nextState(FSRS6_W, null, 0, Again);
    for (let i = 0; i < 5000; i++) {
      st = nextState(FSRS6_W, st, rand() * 400, GRADES[Math.floor(rand() * 4)]);
      expect(st.stability).toBeGreaterThanOrEqual(S_MIN - EXACT);
      expect(st.stability).toBeLessThanOrEqual(36_500 + EXACT);
      expect(Number.isFinite(st.stability)).toBe(true);
    }
  });
});

describe("intervalDays", () => {
  it("matches next_interval at the default 90% retention", () => {
    const rand = mulberry32(0xaaaa);
    for (let i = 0; i < 3000; i++) {
      const s = S_MIN + rand() * 5000;
      expect(intervalDays(FSRS6_W, s)).toBe(ref.next_interval(s, 0));
    }
  });

  it("shortens as requested retention rises", () => {
    // Not an oracle check — a property. Asking to remember more means seeing it
    // sooner, and a sign error here would survive every comparison above.
    const s = 100;
    const at80 = intervalDays(FSRS6_W, s, 0.8);
    const at90 = intervalDays(FSRS6_W, s, 0.9);
    const at97 = intervalDays(FSRS6_W, s, 0.97);
    expect(at80).toBeGreaterThan(at90);
    expect(at90).toBeGreaterThan(at97);
  });

  it("never schedules less than a day out", () => {
    for (const s of [S_MIN, 0.01, 0.1, 0.5]) {
      expect(intervalDays(FSRS6_W, s)).toBeGreaterThanOrEqual(1);
    }
  });

  it("rejects a retention outside (0,1]", () => {
    expect(() => intervalDays(FSRS6_W, 10, 0)).toThrow(RangeError);
    expect(() => intervalDays(FSRS6_W, 10, 1.1)).toThrow(RangeError);
  });
});

describe("input validation", () => {
  it("rejects negative elapsed days", () => {
    expect(() => nextState(FSRS6_W, { stability: 5, difficulty: 5 }, -1, Good)).toThrow(
      RangeError,
    );
  });

  it("rejects a grade outside 1-4", () => {
    expect(() =>
      nextState(FSRS6_W, { stability: 5, difficulty: 5 }, 1, 0 as Grade),
    ).toThrow(RangeError);
    expect(() =>
      nextState(FSRS6_W, { stability: 5, difficulty: 5 }, 1, 5 as Grade),
    ).toThrow(RangeError);
  });

  it("rejects a corrupt memory state rather than scheduling from it", () => {
    expect(() => nextState(FSRS6_W, { stability: 5, difficulty: 0 }, 1, Good)).toThrow(
      RangeError,
    );
    expect(() => nextState(FSRS6_W, { stability: 0, difficulty: 5 }, 1, Good)).toThrow(
      RangeError,
    );
  });
});
