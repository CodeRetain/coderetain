import type { Concept, MemoryState, TrackId } from "../types";
import { dueList } from "./scheduler";
import { isCompleted, unmetPrerequisites } from "./prereqs";

// What one sitting looks like: everything the scheduler says is due, then at
// most one concept the learner has never done. Both halves are derived — the
// queue is the scheduler's own dueList, and the new concept comes from the
// prerequisite graph. Nothing here invents a target count or a daily quota.

export type SessionKind =
  "first-run" | "reviews-and-new" | "reviews-only" | "new-only" | "caught-up";

export interface DailySession {
  kind: SessionKind;
  /** due reviews, soonest-due first — the exact queue startReviews walks */
  due: Concept[];
  /** the single new concept the session ends on, or null when none is ready */
  newConcept: Concept | null;
  /** started but not yet due, so the learner can be told when to come back */
  nextDueAt: number | null;
  /** new concepts held back by an unmet prerequisite, for honest empty states */
  lockedCount: number;
}

/**
 * The one new concept to introduce next, or null.
 *
 * Ranked by: unlocked first (an unmet prerequisite is disqualifying, never a
 * tiebreak), then the learner's focus track, then a track they have already
 * started, then course order.
 *
 * The started-track preference is a judgment call — it keeps someone who is
 * three concepts into React from being pulled back to JavaScript — and it
 * survives here, one tier below focus. Focus outranks it because it is the
 * only one of the two the learner actually said out loud.
 *
 * `concepts` must arrive in course order. Position in the array IS the
 * curriculum-order tiebreak, so passing authoring order silently teaches the
 * track in the wrong sequence. The store passes SYLLABUS_ORDER.
 */
export function recommendedNext(
  concepts: Concept[],
  mem: Record<string, MemoryState>,
  focusTrackId: TrackId | null = null,
): Concept | null {
  const startedTracks = new Set(
    concepts.filter((c) => isCompleted(mem, c.id)).map((c) => c.track),
  );
  let best: Concept | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  for (let i = 0; i < concepts.length; i++) {
    const c = concepts[i];
    if (isCompleted(mem, c.id)) continue;
    if (unmetPrerequisites(concepts, c, mem).length > 0) continue;
    const tier = c.track === focusTrackId ? 0 : startedTracks.has(c.track) ? 1 : 2;
    const rank = tier * concepts.length + i;
    if (rank < bestRank) {
      bestRank = rank;
      best = c;
    }
  }
  return best;
}

export function planSession(
  concepts: Concept[],
  mem: Record<string, MemoryState>,
  now: number,
  focusTrackId: TrackId | null = null,
): DailySession {
  const due = dueList(concepts, mem, now);
  const newConcept = recommendedNext(concepts, mem, focusTrackId);
  const started = concepts.filter((c) => isCompleted(mem, c.id));
  const scheduled = started
    .map((c) => mem[c.id].dueAt)
    .filter((d): d is number => d !== null && d !== undefined);
  const lockedCount = concepts.filter(
    (c) => !isCompleted(mem, c.id) && unmetPrerequisites(concepts, c, mem).length > 0,
  ).length;
  const nextDueAt = scheduled.length > 0 ? Math.min(...scheduled) : null;

  const kind: SessionKind =
    started.length === 0
      ? "first-run"
      : due.length > 0
        ? newConcept
          ? "reviews-and-new"
          : "reviews-only"
        : newConcept
          ? "new-only"
          : "caught-up";

  return { kind, due, newConcept, nextDueAt, lockedCount };
}

/** How many items the session contains, reviews plus the new concept. */
export const sessionLength = (plan: DailySession): number =>
  plan.due.length + (plan.newConcept ? 1 : 0);
