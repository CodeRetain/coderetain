import type {
  AssistanceLevel,
  Concept,
  Hint,
  MemoryState,
  ReviewRecord,
  Status,
  Streak,
} from "../types";
import {
  Again,
  Easy,
  FSRS6_W,
  Good,
  intervalDays,
  nextState,
  retrievability,
  S_MIN,
  type FsrsState,
  type Grade,
} from "./fsrs";
import { gradeOf, gradeReason, isLapse } from "./grade";
import { tierOf } from "./tiers";

// The review engine. No React, no Date.now(): callers pass `now` so this stays
// testable and the demo clock (time-travel) works by offsetting a single value.
//
// The scheduling model is FSRS-6 as of schema v3 — the arithmetic lives in
// engine/fsrs and is checked against a reference implementation there. What
// remains here is everything FSRS does not have an opinion about: how a coding
// session becomes a grade (engine/grade), what the learner is told afterwards,
// and the relearning flag that "mark lapsed" sets.
//
// The rule the old SM-2 model was built around survives the swap unchanged,
// because FSRS does not conflict with it: the scheduler measures recall, not
// eventual success. Help or retries mean the memory was not there today, and
// that is what gets recorded — whatever the pass felt like afterwards.

export const DAY = 86_400_000;

/** Relearning confirmations come back after this many days. FSRS would often
 * say sooner; a coding challenge is not a flashcard and there is no value in
 * re-serving one twice in an afternoon. */
export const RELEARN_DAYS = 1;

/**
 * Recall probability below which a concept reads as slipping away.
 *
 * Chosen to land where the old rule landed rather than picked for roundness.
 * v2 called a concept fragile once it was overdue by half its own stability;
 * on the FSRS-6 curve that point is R ≈ 0.87, so 0.85 keeps the label meaning
 * what learners already saw it mean — while now saying it in terms of the thing
 * actually being claimed. It fires at roughly 1.9× stability elapsed.
 *
 * Resist lowering this to a rounder 0.7 or 0.8: the power curve is very flat
 * out at long intervals, and 0.7 would not flag a 30-day concept until it was
 * nine months overdue.
 */
const FRAGILE_BELOW = 0.85;

export const defaultMemory = (): MemoryState => ({
  stability: 0,
  difficulty: 0,
  dueAt: null,
  lastReview: null,
  reps: 0,
  lapses: 0,
  vNext: 0,
});

/**
 * FSRS memory, or null when this concept has no usable state. The zero sentinel
 * matches FSRS's own "no state yet" convention.
 *
 * The rejection check deliberately mirrors the one `nextState` throws on, so
 * anything this lets through is schedulable. A record that's corrupt,
 * hand-edited or half-migrated, say with difficulty still on the old 0 to 1
 * scale, reads as "treat this as a first review" rather than throwing in the
 * middle of someone's session. Losing one concept's history is annoying. A
 * store exception on the commit path loses the whole session.
 */
export function fsrsStateOf(m: MemoryState): FsrsState | null {
  if (m.reps === 0) return null;
  if (!Number.isFinite(m.stability) || m.stability < S_MIN) return null;
  if (!Number.isFinite(m.difficulty) || m.difficulty < 1) return null;
  return { stability: m.stability, difficulty: m.difficulty };
}

/** Days since the previous review. FSRS reads elapsed time, not lateness, so
 * this is measured from `lastReview` rather than from `dueAt`. Negative clock
 * movement (a time-travel demo, a corrected system clock) floors at 0, which
 * takes the same-day path rather than throwing. */
export function elapsedDays(m: MemoryState, now: number): number {
  if (m.lastReview == null) return 0;
  return Math.max(0, (now - m.lastReview) / DAY);
}

/** Apply one graded review and produce the next memory state. The single place
 * FSRS is entered from; everything else here decides the grade or the wording. */
function advance(m: MemoryState, g: Grade, now: number): MemoryState {
  const next = nextState(FSRS6_W, fsrsStateOf(m), elapsedDays(m, now), g);
  const days = isLapse(g) ? RELEARN_DAYS : intervalDays(FSRS6_W, next.stability);
  return {
    ...m,
    stability: next.stability,
    difficulty: next.difficulty,
    dueAt: now + days * DAY,
    lastReview: now,
    reps: m.reps + 1,
    lapses: m.lapses + (isLapse(g) ? 1 : 0),
    updatedAt: now,
  };
}

export const memOf = (mem: Record<string, MemoryState>, id: string): MemoryState =>
  mem[id] || defaultMemory();

const f1 = (x: number) => String(Math.round(x * 10) / 10);

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export function fdate(ts: number): string {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/**
 * fragile is checked before durable on purpose: an overdue durable reads
 * fragile.
 *
 * Under FSRS this can ask the honest question directly — "how likely is recall
 * right now" — instead of the old proxy of how far past due it is as a fraction
 * of stability. The two mostly agree; they part company on a concept with a
 * very long interval, which the proxy called fragile a week late and the curve
 * correctly still puts above 90%.
 */
export function statusOf(m: MemoryState | undefined, now: number): Status {
  if (!m || m.reps === 0) return "new";
  const state = fsrsStateOf(m);
  if (
    state &&
    retrievability(FSRS6_W, elapsedDays(m, now), state.stability) < FRAGILE_BELOW
  ) {
    return "fragile";
  }
  // one definition of durable, in engine/tiers, read by the map's ring and the
  // session card's copy as well as by this
  if (tierOf(m) === "durable") return "durable";
  return "learning";
}

// Due concepts, soonest first. Returns the concept objects (views want titles).
export function dueList(
  concepts: Concept[],
  mem: Record<string, MemoryState>,
  now: number,
): Concept[] {
  return concepts
    .filter((c) => {
      const m = mem[c.id];
      return m && m.reps > 0 && m.dueAt !== null && m.dueAt <= now;
    })
    .sort((a, b) => (mem[a.id].dueAt ?? 0) - (mem[b.id].dueAt ?? 0));
}

export type OutcomeKind =
  | "learned"
  | "practice"
  | "reviewPass"
  | "relearned"
  | "corrective"
  | "relearn"
  | "lapsed"
  /** A locked compare item's serving ended on a miss outside review — see
   * `missedOutcome`. Not a scheduling outcome: intro and practice never touch
   * the schedule on this path either. */
  | "missed"
  /** Not a scheduling outcome: another tab graded this revision first, so this
   * one was refused rather than counted twice. Never reaches the review log. */
  | "superseded";
export interface Outcome {
  kind: OutcomeKind;
  detail: string;
  gain?: string;
}
export interface Applied {
  mem: MemoryState;
  outcome: Outcome;
}

/** What the item session actually looked like, fed to the scheduler in place
 * of the bare easy/hard click. The first attempt is the memory measurement;
 * everything after it is relearning. */
export interface ReviewSignals {
  firstAttemptPass: boolean;
  assistance: AssistanceLevel;
  easy: boolean;
  now: number;
}

/**
 * First-ever pass.
 *
 * This used to hard-code "due tomorrow, stability 1", on the reasoning that day
 * one is where forgetting is fastest. FSRS agrees with the reasoning and
 * disagrees with the number: its initial stability for a Good first exposure is
 * about 2.3 days, fitted against a very large amount of real review data. The
 * hard-coded 1 was a guess, so the fitted value wins and the first review now
 * lands on day two. See docs/decisions.md.
 *
 * `grade` exists for cold diagnostics (docs/cold-diagnostics.md). Reading the
 * lesson and then reproducing it is a Good first exposure; reproducing it
 * without reading anything is an Easy one, and FSRS already knows what that is
 * worth — 8.3 days of initial stability against 2.3. There is no separate
 * schedule for a cold pass, only a different first grade.
 */
export function applyIntro(m: MemoryState, now: number, grade: Grade = Good): Applied {
  const mem = advance({ ...m, reps: 0 }, grade, now);
  return {
    mem,
    outcome: {
      kind: "learned",
      detail:
        grade === Easy
          ? `first review ${fdate(mem.dueAt ?? now)} · you did that without the lesson, so it starts further out`
          : `first review ${fdate(mem.dueAt ?? now)} · early, while forgetting is fastest`,
    },
  };
}

// Re-doing the intro after it's been learned: no schedule change.
export function practiceOutcome(m: MemoryState): Outcome {
  return {
    kind: "practice",
    detail: `schedule unchanged · next review ${m.dueAt !== null ? fdate(m.dueAt) : "—"}`,
  };
}

/**
 * A locked compare item ends its serving without a pass, outside review.
 *
 * Every other kind can keep retrying in place until it passes; a locked,
 * revealed wrong claim can't honestly offer that, and neither intro nor
 * practice has a fail grade to record — `applyIntro` only ever grades a
 * pass, and practice never touches the schedule either way. So the miss
 * resolves the same schedule-neutral way `practiceOutcome` does, just
 * labelled as what it is.
 */
export function missedOutcome(m: MemoryState): Outcome {
  return {
    kind: "missed",
    detail: `schedule unchanged · next review ${m.dueAt !== null ? fdate(m.dueAt) : "—"}`,
  };
}

/** A clean pass, graded Good or Easy. Kept as its own export because the intro
 * and practice paths need to schedule a pass without assembling a full
 * ReviewSignals. */
export function applyReviewPass(
  m: MemoryState,
  opts: { easy: boolean; now: number },
): Applied {
  const before = m.stability;
  const mem = advance({ ...m, vNext: m.vNext + 1 }, opts.easy ? 4 : 3, opts.now);
  return {
    mem,
    outcome: {
      kind: "reviewPass",
      gain: `+${f1(mem.stability - before)}d`,
      detail:
        `stability ${f1(before)}d → ${f1(mem.stability)}d · next due ${fdate(mem.dueAt ?? opts.now)}` +
        (opts.easy ? " · rated easy" : ""),
    },
  };
}

/**
 * "Mark lapsed" — an explicit give-up.
 *
 * Graded Again like any other failure, so the stability arithmetic is FSRS's
 * rather than the old flat ×0.4. Lapse still shortens rather than resets, which
 * was always the point; FSRS just does it in proportion to how established the
 * memory was, so a concept held for a year lands much softer than one held for
 * a week.
 *
 * `relearn` is ours and survives the migration: due tomorrow AND it must be
 * completed again before the normal schedule resumes.
 */
export function applyLapse(m: MemoryState, now: number): Applied {
  const before = m.stability;
  const beforeD = m.difficulty;
  const mem = { ...advance({ ...m, vNext: m.vNext + 1 }, Again, now), relearn: true };
  return {
    mem,
    outcome: {
      kind: "lapsed",
      detail:
        `stability ${f1(before)}d → ${f1(mem.stability)}d · difficulty ${f1(beforeD)} → ${f1(mem.difficulty)} · ` +
        `due tomorrow — shortened, not reset · pass it once to rejoin the schedule`,
    },
  };
}

/** Which help the ladder gave, from the highest tier revealed. The last tier
 * is always the full solution (or the expected output on predicts); any
 * earlier tier that carries code is a code hint; the rest are conceptual. */
export function assistanceOf(hints: Hint[], tier: number): AssistanceLevel {
  if (tier <= 0 || hints.length === 0) return "none";
  if (tier >= hints.length) return "solution_revealed";
  return hints.slice(0, tier).some((h) => h.hasCode) ? "code_hint" : "conceptual_hint";
}

/**
 * Resolve a passed review using the whole session, not just the felt rating.
 *
 * - unassisted first-attempt pass: Good, or Easy if the learner said so
 * - conceptual hint but still first-attempt: Hard — real but shaky recall, so
 *   the interval grows a little and the easy rating cannot reach the grade
 * - solution revealed: scheduled as a lapse ("felt easy" after reading the
 *   answer is not recall)
 * - failed attempts first, or hint code seen: Again. SM-2 held stability here
 *   and brought the item back tomorrow; FSRS treats it as the lapse it is, so
 *   stability shortens — softly for a well-established concept, hard for a new
 *   one — and it still comes back tomorrow to be re-proven
 * - concept in relearn (after "mark lapsed"): completing it without the
 *   solution is the corrective success that puts it back on the schedule;
 *   revealing the solution keeps it in relearn
 */
export function resolveReview(m: MemoryState, sig: ReviewSignals): Applied {
  const grade = gradeOf(sig);
  if (m.relearn) return resolveCorrective(m, sig, grade);

  const before = m.stability;
  const mem = advance({ ...m, vNext: m.vNext + 1 }, grade, sig.now);
  const due = fdate(mem.dueAt ?? sig.now);

  if (!isLapse(grade)) {
    return {
      mem,
      outcome: {
        kind: "reviewPass",
        gain: `+${f1(mem.stability - before)}d`,
        detail:
          `${gradeReason(sig)} · stability ${f1(before)}d → ${f1(mem.stability)}d · next due ${due}` +
          (grade === 2 ? " — hinted recall grows less, whatever it felt like" : ""),
      },
    };
  }
  return {
    mem,
    outcome: {
      kind: "relearned",
      detail: `${gradeReason(sig)} — scheduled as a lapse · stability ${f1(before)}d → ${f1(mem.stability)}d · confirm it tomorrow, ${due}`,
    },
  };
}

/**
 * A concept in relearning, i.e. one "mark lapsed" put there.
 *
 * The stability arithmetic is the same FSRS call as anywhere else — what
 * differs is only whether the concept is released back onto the normal
 * schedule. Any grade above Again is the corrective success that releases it;
 * Again keeps it in relearning.
 */
function resolveCorrective(m: MemoryState, sig: ReviewSignals, grade: Grade): Applied {
  const advanced = advance({ ...m, vNext: m.vNext + 1 }, grade, sig.now);
  if (isLapse(grade)) {
    const mem = { ...advanced, relearn: true };
    return {
      mem,
      outcome: {
        kind: "relearn",
        detail: `${gradeReason(sig)} — still relearning · due tomorrow, ${fdate(mem.dueAt ?? sig.now)}`,
      },
    };
  }
  const mem = { ...advanced, relearn: false };
  return {
    mem,
    outcome: {
      kind: "corrective",
      detail: `corrected — back on the schedule · stability ${f1(mem.stability)}d · next due ${fdate(mem.dueAt ?? sig.now)}`,
    },
  };
}

/** Fine-grained session classification for the analytics event, coarser than
 * the log but finer than Outcome.kind. Fixed enum values only. */
export type ReviewResult =
  | "independent"
  | "after_errors"
  | "after_conceptual_hint"
  | "after_code_hint"
  | "solution_revealed"
  | "gave_up"
  | "corrective_success"
  | "relearn_retry";

export function classifyReview(
  sig: { firstAttemptPass: boolean; assistance: AssistanceLevel },
  kind: OutcomeKind,
): ReviewResult {
  if (kind === "lapsed") return "gave_up";
  if (kind === "corrective") return "corrective_success";
  if (kind === "relearn") return "relearn_retry";
  if (sig.assistance === "solution_revealed") return "solution_revealed";
  if (sig.assistance === "code_hint") return "after_code_hint";
  if (sig.assistance === "conceptual_hint") return "after_conceptual_hint";
  return sig.firstAttemptPass ? "independent" : "after_errors";
}

/** Calendar-day index in the machine's local timezone. Uses the offset at the
 * given instant, so DST transitions keep adjacent days exactly 1 apart. */
export function localDayNumber(ts: number): number {
  return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60_000) / DAY);
}

// Streak days are local calendar days — the same days the UI prints. UTC
// boundaries silently broke evening streaks in any zone west of Greenwich.
//
// D13: a streak day exists only when something was due. A day with nothing
// due is neutral — it can neither extend the streak nor break it — and only
// a due day that passes with zero completed reviews breaks it. That leaves
// two facts to establish per day: was anything due, and was anything
// completed. `dueByDay` answers the first from `mem` alone: a concept stays
// "due since" its own `dueAt` until it is reviewed, so a day that got
// skipped keeps showing it there indefinitely. The second comes from the
// review log's timestamps, since a skipped concept's `dueAt` says nothing
// about days after it was finally reviewed.

/** True if some concept was already due by the end of local day `day` —
 * calendar-day-grained, unlike `dueList`'s instant-based `dueAt <= now`,
 * because a streak counts days, not moments. */
function dueByDay(mem: Record<string, MemoryState>, day: number): boolean {
  return Object.values(mem).some(
    (m) => m.reps > 0 && m.dueAt !== null && localDayNumber(m.dueAt) <= day,
  );
}

/**
 * Did a day strictly between `streak.last` and `today` have something due
 * and nothing completed to satisfy it — the one fact D13 says breaks the
 * streak.
 *
 * A linear scan of that gap, which is normally 0 or 1 days wide (every
 * graded review, due or not, moves `streak.last` forward) and only grows
 * with a genuine absence from the app. Shared verbatim by the grading path
 * and the header display so there is exactly one definition of "missed".
 */
export function dueDayMissed(
  mem: Record<string, MemoryState>,
  log: readonly ReviewRecord[],
  last: number | null,
  today: number,
): boolean {
  if (last === null) return false;
  const completedDays = new Set(log.map((r) => localDayNumber(r.ts)));
  for (let day = last + 1; day < today; day++) {
    if (completedDays.has(day)) continue;
    if (dueByDay(mem, day)) return true;
  }
  return false;
}

export function nextStreak(
  streak: Streak,
  mem: Record<string, MemoryState>,
  log: readonly ReviewRecord[],
  now: number,
): Streak {
  const today = localDayNumber(now);
  if (streak.last === today) return streak;
  // Bootstrap: a learner's very first graded review has nothing to have been
  // "due" against yet, but the streak still starts at 1 here rather than at
  // the first genuine due day — see the "first-ever review" case below.
  if (streak.last === null) return { count: 1, last: today };
  if (dueDayMissed(mem, log, streak.last, today)) return { count: 1, last: today };
  if (dueByDay(mem, today)) return { count: streak.count + 1, last: today };
  // Nothing was due today either: a neutral day, carried forward unchanged.
  return { count: streak.count, last: today };
}

/**
 * Persistence v1 stored streak.last as a UTC day index; v2 uses local days.
 * Re-anchor via that day's UTC noon, which lands on the same calendar date in
 * every zone within ±12h — an upgrade must never eat a live streak.
 */
export function migrateStreakToLocalDays(streak: Streak): Streak {
  if (streak.last == null) return { count: streak.count || 0, last: null };
  return { count: streak.count, last: localDayNumber(streak.last * DAY + DAY / 2) };
}
