import type { MemoryState } from "../types";

/**
 * How strongly a concept is held, on one axis, in one place.
 *
 * This is deliberately NOT `Status`. Status answers "what should the learner do
 * about this now", so it folds in overdue-ness: an overdue durable concept
 * reads `fragile`, which is the right thing to colour a dot with and the wrong
 * thing to decide cue level from. A concept the learner has held for a month is
 * still a concept they have held for a month on the day it comes due.
 *
 * Three tiers, because three is what the cue policy needs: descriptive cues
 * while it is being learned, fewer once it is holding, none once it is durable
 * (docs/decisions.md, and the policy itself in content/concepts).
 *
 * The thresholds were spread across four files before this one existed — the
 * durable rule in `statusOf`, the number 21 again in the skill map's ring, the
 * number 21 again in the session card's copy, and no definition of the middle
 * tier anywhere. Every one of them now reads from here.
 */
export type StabilityTier = "learning" | "holding" | "durable";

/** Days of stability at which a concept counts as durable, and the reps floor
 * that stops one lucky long interval from claiming it. Both are the rule
 * `statusOf` has always applied; they live here so there is one copy. */
export const DURABLE_STABILITY_DAYS = 21;
export const DURABLE_MIN_REPS = 4;

/**
 * Days of stability at which a concept stops being learned and starts being
 * held. New with the tiers, and the one number here that is a judgment rather
 * than an existing rule: a week is the point at which a review has survived at
 * least one ordinary gap rather than a same-session one, which is the least a
 * cue reduction should be based on.
 */
export const HOLDING_STABILITY_DAYS = 7;

/** Which tier a memory record sits in. An unreviewed record is `learning` —
 * there is no evidence to reduce cues on. */
export function tierOf(m: MemoryState | undefined): StabilityTier {
  if (!m || m.reps === 0) return "learning";
  if (m.reps >= DURABLE_MIN_REPS && m.stability >= DURABLE_STABILITY_DAYS) {
    return "durable";
  }
  if (m.stability >= HOLDING_STABILITY_DAYS) return "holding";
  return "learning";
}

/** How full a stability ring should read. Clamped so a just-started concept
 * still shows something, which is what the skill map has always drawn. */
export const durableFraction = (stability: number): number =>
  Math.max(0.05, Math.min(1, stability / DURABLE_STABILITY_DAYS));
