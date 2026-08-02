import type { ReviewRecord } from "../types";

// What the review log is allowed to be used for, and by whom.
//
// The log has two jobs and they want different things from it. As *history* it
// is complete and immutable: every review the learner ever did, shown back to
// them, exported in their backup, never edited. As *training data* for weight
// optimisation it must be trustworthy, and a stretch of it is not.
//
// Two defects live in records written before late July 2026 (sessions 7 and 8
// in docs/REVIEW-FIXES-LOG.md):
//
//   - a completed item kept the learner's own correct answer in the draft
//     buffer and handed it back when the variant rotated, so opening it and
//     pressing run recorded an unassisted first-attempt pass
//   - a grading run could outlive the item that started it and apply to
//     whatever replaced it
//
// Both wrote records that claim clean recall. Nothing in the content of such a
// record distinguishes it from a real one — that is what makes this a policy
// problem rather than a filtering problem. The log is append-only by design, so
// they cannot be corrected, and deleting them would mean editing a history
// whose whole value is that it is never edited.
//
// So: they stay, and they are labelled. Every record written by a build with
// the fixes carries `provenance: "verified"`. Calibration reads only those.
// Display reads everything.
//
// This costs whatever real reviews happened before the cut. That is the right
// trade — a scheduler fitted partly on fabricated recall would be confidently
// wrong for months, and nobody would be able to tell.

/** Records fit to calibrate weights against: written by a build whose grading
 * is known-honest. Absence of the stamp is the signal — see ReviewRecord. */
export function calibrationSet(log: readonly ReviewRecord[]): ReviewRecord[] {
  return log.filter((r) => r.provenance === "verified");
}

/** Everything the learner did, in the order it was written. History, not
 * training data — use this for anything shown or exported. */
export function historySet(log: readonly ReviewRecord[]): readonly ReviewRecord[] {
  return log;
}

export interface CalibrationCoverage {
  total: number;
  usable: number;
  /** Records excluded because they predate the integrity fixes. */
  excluded: number;
  /** Timestamp of the newest excluded record, i.e. where the cut falls for this
   * learner. Null when nothing is excluded. */
  cutAt: number | null;
  /** Distinct concepts with at least one usable record. */
  concepts: number;
}

/**
 * How much of this learner's history can actually be trained on.
 *
 * Surfaced rather than kept internal because the honest answer to "why does my
 * scheduler still feel generic" may be "there are 40 usable reviews". Weight
 * optimisation on a small sample is worse than the population defaults, and
 * this is the number that decides.
 */
export function calibrationCoverage(log: readonly ReviewRecord[]): CalibrationCoverage {
  const usable = calibrationSet(log);
  const excluded = log.filter((r) => r.provenance !== "verified");
  let cutAt: number | null = null;
  for (const r of excluded) if (cutAt === null || r.ts > cutAt) cutAt = r.ts;
  return {
    total: log.length,
    usable: usable.length,
    excluded: excluded.length,
    cutAt,
    concepts: new Set(usable.map((r) => r.conceptId)).size,
  };
}

/**
 * Minimum usable reviews before per-learner weight optimisation is worth
 * running at all.
 *
 * FSRS's own guidance is around a thousand; this is deliberately lower because
 * a coding item is a much slower, higher-signal event than a flashcard, and
 * because the alternative is never fitting. Below this, the population defaults
 * in engine/fsrs stand.
 */
export const MIN_CALIBRATION_RECORDS = 400;

export function canCalibrate(log: readonly ReviewRecord[]): boolean {
  return calibrationSet(log).length >= MIN_CALIBRATION_RECORDS;
}

// ---- per-variant difficulty ----
//
// FSRS tracks difficulty per concept. But a concept ships several variants, and
// they are not interchangeable in practice — one phrasing of a closure question
// lands much harder than another, and a concept that looks "difficult" may just
// have one badly calibrated variant dragging it down.
//
// This does not feed the scheduler. Changing FSRS to carry per-variant
// difficulty would mean a second memory state per item and a much larger
// schema; what it feeds is authoring. A variant that everyone fails is a
// content bug, and this is how it becomes visible.

export interface VariantStats {
  variantId: string;
  conceptId: string;
  itemVersion: number;
  attempts: number;
  /** Share of attempts that were unassisted first-attempt passes, 0–1. */
  cleanRate: number;
  /** Share that needed the solution revealed, 0–1. */
  gaveUpRate: number;
  medianElapsedMs: number;
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Per-variant outcome rates, from calibration-grade records only.
 *
 * Grouped by variant *and* item version: a rewritten challenge is a different
 * measurement instrument, and pooling the two would hide exactly the change an
 * author made to fix it.
 */
export function variantStats(log: readonly ReviewRecord[]): VariantStats[] {
  const groups = new Map<string, ReviewRecord[]>();
  for (const r of calibrationSet(log)) {
    const key = `${r.variantId}@${r.itemVersion ?? 1}`;
    const g = groups.get(key);
    if (g) g.push(r);
    else groups.set(key, [r]);
  }
  const out: VariantStats[] = [];
  for (const rs of groups.values()) {
    const clean = rs.filter(
      (r) => r.firstAttemptResult === "pass" && r.assistanceLevel === "none",
    ).length;
    const gaveUp = rs.filter((r) => r.assistanceLevel === "solution_revealed").length;
    out.push({
      variantId: rs[0].variantId,
      conceptId: rs[0].conceptId,
      itemVersion: rs[0].itemVersion ?? 1,
      attempts: rs.length,
      cleanRate: clean / rs.length,
      gaveUpRate: gaveUp / rs.length,
      medianElapsedMs: median(rs.map((r) => r.elapsedMs)),
    });
  }
  return out.sort((a, b) => a.cleanRate - b.cleanRate);
}

/** Variants worth an author's attention: enough attempts to mean something, and
 * an outcome rate outside what a well-calibrated item should produce. */
export function miscalibratedVariants(
  log: readonly ReviewRecord[],
  minAttempts = 8,
): VariantStats[] {
  return variantStats(log).filter(
    (v) => v.attempts >= minAttempts && (v.cleanRate < 0.25 || v.cleanRate > 0.95),
  );
}
