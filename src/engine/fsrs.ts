// FSRS-6, implemented here rather than pulled in as a dependency.
//
// Why in-repo: the scheduler is the one part of this app whose behaviour I have
// to be able to defend line by line, and it is ~150 lines of arithmetic. Why
// FSRS-6 and not 5: `ts-fsrs` — the reference implementation this is
// differential-tested against — ships 6 as its default, so 5 would mean testing
// against a non-default code path forever.
//
// Correctness is not argued from the formulas below being *readable*. It is
// argued from src/engine/fsrs-oracle.test.ts, which fuzzes this module against
// `ts-fsrs` (a devDependency, never bundled) across the whole state space and
// asserts agreement to 1e-8. Every rounding call here exists to make that
// comparison exact rather than approximate — drop one and the oracle notices.
//
// No Date.now() and no React, same as engine/scheduler: callers pass elapsed
// days, so the demo clock and the tests stay honest.

/** Anki-compatible grade. `Manual` (0) is deliberately absent: nothing in this
 * app rates a review by hand, every grade is derived from what the learner
 * actually did (see gradeOf in engine/grade). */
export type Grade = 1 | 2 | 3 | 4;
export const Again: Grade = 1;
export const Hard: Grade = 2;
export const Good: Grade = 3;
export const Easy: Grade = 4;

/**
 * FSRS-6 default weights, w[0..20]. w[20] is the decay term.
 *
 * These are the population defaults from the FSRS-6 fit — they are a starting
 * point, not a truth. Per-learner optimisation needs a fit over the review log
 * (see docs/decisions.md, "Calibrating the weights"), which is why every
 * function here takes `w` rather than closing over this array.
 */
export const FSRS6_W: readonly number[] = Object.freeze([
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
]);

/** Stability floor. Below this the forgetting curve stops being meaningful. */
export const S_MIN = 0.001;
/** Stability ceiling, in days — 100 years. */
export const S_MAX = 36_500;
/** Ceiling on a *first* stability, so one Easy on day one can't schedule a
 * decade out. */
export const INIT_S_MAX = 100;

/** Target probability of recall at the moment a card comes due. */
export const DEFAULT_RETENTION = 0.9;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/** Round to `d` decimals. Present at every step because the reference
 * implementation rounds at every step; without it the oracle test can only
 * assert approximate agreement, which would hide a real divergence. */
export function roundTo(n: number, d: number): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Decay and factor derived from w[20]. FACTOR is chosen so that R = 0.9
 * exactly when elapsed days equals stability — which is what makes "stability"
 * mean "the interval at which you have a 90% chance of recall". */
export function decayFactor(w: readonly number[]): { decay: number; factor: number } {
  const decay = -w[20];
  const factor = roundTo(Math.exp(Math.log(0.9) / decay) - 1, 8);
  return { decay, factor };
}

/**
 * Probability of recall `t` days after a review, given stability `s`.
 *
 * A power curve, not an exponential. The distinction matters: exponential decay
 * says the chance of forgetting in the next hour is the same whether you last
 * saw it yesterday or last year, which is not how memory behaves.
 */
export function retrievability(w: readonly number[], t: number, s: number): number {
  const { decay, factor } = decayFactor(w);
  return roundTo(Math.pow(1 + (factor * t) / s, decay), 8);
}

/** Stability after the very first review, straight from the weights. */
export function initStability(w: readonly number[], g: Grade): number {
  return clamp(w[g - 1], S_MIN, INIT_S_MAX);
}

/**
 * D₀ before clamping.
 *
 * Kept separate because the two callers genuinely need different values, and
 * conflating them is a silent ~0.006-per-review difficulty drift. As a starting
 * difficulty this must be clamped into 1–10. As the mean-reversion target in
 * `nextDifficulty` it must not be: with the FSRS-6 defaults D₀(Easy) evaluates
 * to about −4.77, and the reference implementation reverts toward that raw
 * value, not toward the clamped 1. The oracle test caught this the first time
 * it ran.
 */
function initDifficultyRaw(w: readonly number[], g: Grade): number {
  return roundTo(w[4] - Math.exp((g - 1) * w[5]) + 1, 8);
}

/** Difficulty after the very first review, on FSRS's 1–10 scale. */
export function initDifficulty(w: readonly number[], g: Grade): number {
  return clamp(initDifficultyRaw(w, g), 1, 10);
}

/** Difficulty moves less when it is already extreme — without this, a run of
 * Easy ratings pins difficulty at the floor and it never recovers. */
function linearDamping(deltaD: number, oldD: number): number {
  return roundTo((deltaD * (10 - oldD)) / 9, 8);
}

/** Pull back toward the difficulty an Easy first review would have produced, so
 * one bad day doesn't permanently mark a concept as hard. */
function meanReversion(w: readonly number[], init: number, current: number): number {
  return roundTo(w[7] * init + (1 - w[7]) * current, 8);
}

export function nextDifficulty(w: readonly number[], d: number, g: Grade): number {
  const deltaD = -w[6] * (g - 3);
  const nextD = d + linearDamping(deltaD, d);
  return clamp(meanReversion(w, initDifficultyRaw(w, Easy), nextD), 1, 10);
}

/**
 * Stability after a successful recall.
 *
 * The `(exp(w10 * (1 - r)) - 1)` term is the interesting one: the gain is
 * largest when retrievability was *low* — recalling something you had nearly
 * forgotten teaches the schedule far more than recalling something you saw
 * yesterday. That is the whole argument for spacing.
 */
export function nextRecallStability(
  w: readonly number[],
  d: number,
  s: number,
  r: number,
  g: Grade,
): number {
  const hardPenalty = g === Hard ? w[15] : 1;
  const easyBonus = g === Easy ? w[16] : 1;
  return roundTo(
    clamp(
      s *
        (1 +
          Math.exp(w[8]) *
            (11 - d) *
            Math.pow(s, -w[9]) *
            (Math.exp((1 - r) * w[10]) - 1) *
            hardPenalty *
            easyBonus),
      S_MIN,
      S_MAX,
    ),
    8,
  );
}

/** Stability after a failure. Note it reads `s` only through `(s+1)^w13` — a
 * lapse shortens the interval, it does not reset it, and a well-established
 * concept lands softer than a shaky one. */
export function nextForgetStability(
  w: readonly number[],
  d: number,
  s: number,
  r: number,
): number {
  return roundTo(
    clamp(
      w[11] *
        Math.pow(d, -w[12]) *
        (Math.pow(s + 1, w[13]) - 1) *
        Math.exp((1 - r) * w[14]),
      S_MIN,
      S_MAX,
    ),
    8,
  );
}

/** Stability for a same-day repeat. Passing again an hour later is worth
 * something, but far less than passing at the scheduled interval. */
export function nextShortTermStability(
  w: readonly number[],
  s: number,
  g: Grade,
): number {
  const sinc = Math.pow(s, -w[19]) * Math.exp(w[17] * (g - 3 + w[18]));
  const masked = g >= Hard ? Math.max(sinc, 1) : sinc;
  return roundTo(clamp(s * masked, S_MIN, S_MAX), 8);
}

/** Stability and difficulty. `null` means never reviewed. */
export interface FsrsState {
  stability: number;
  difficulty: number;
}

/**
 * Advance memory by one review.
 *
 * @param t elapsed days since the previous review. 0 means same-day, which
 *   takes the short-term path rather than the interval path.
 */
export function nextState(
  w: readonly number[],
  prev: FsrsState | null,
  t: number,
  g: Grade,
): FsrsState {
  if (!Number.isFinite(t) || t < 0)
    throw new RangeError(`elapsed days must be >= 0, got ${t}`);
  if (g < 1 || g > 4) throw new RangeError(`grade must be 1-4, got ${g}`);

  if (prev === null) {
    return { difficulty: initDifficulty(w, g), stability: initStability(w, g) };
  }
  const { difficulty: d, stability: s } = prev;
  if (d < 1 || s < S_MIN) {
    throw new RangeError(`invalid memory state { difficulty: ${d}, stability: ${s} }`);
  }

  const r = retrievability(w, t, s);
  let stability: number;
  if (t === 0) {
    stability = nextShortTermStability(w, s, g);
  } else if (g === Again) {
    // Two bounds, and the tighter one wins: a lapse can't leave stability
    // higher than the same-day path would have, and can't leave it higher than
    // the post-failure formula says.
    const afterFail = nextForgetStability(w, d, s, r);
    const floor = s / Math.exp(w[17] * w[18]);
    stability = clamp(roundTo(floor, 8), S_MIN, afterFail);
  } else {
    stability = nextRecallStability(w, d, s, r, g);
  }
  return { difficulty: nextDifficulty(w, d, g), stability };
}

/** Days until R falls to `retention`. This is the scheduling decision — every
 * "next due" in the app is this number. */
export function intervalDays(
  w: readonly number[],
  stability: number,
  retention: number = DEFAULT_RETENTION,
): number {
  if (retention <= 0 || retention > 1) {
    throw new RangeError(`retention must be in (0,1], got ${retention}`);
  }
  const { decay, factor } = decayFactor(w);
  const modifier = roundTo((Math.pow(retention, 1 / decay) - 1) / factor, 8);
  return Math.min(Math.max(1, Math.round(stability * modifier)), S_MAX);
}
