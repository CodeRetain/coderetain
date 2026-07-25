import type { AssistanceLevel, Concept, Hint, MemoryState, Status, Streak } from "../types";

// The review engine, lifted out of the prototype component into pure functions.
// No React, no Date.now(): callers pass `now` so this stays testable and the
// demo clock (time-travel) works by offsetting a single value.
//
// This is deliberately the prototype's simplified SM-2-ish model, ported number
// for number. FSRS replaces it later (see docs/decisions.md) — same call shape.
//
// One rule the numbers all serve: the scheduler measures recall, not eventual
// success. Only an unassisted first-attempt pass earns the full interval; help
// or retries downgrade the credit no matter how the pass felt afterwards.

export const DAY = 86_400_000;

/** Relearning confirmations (recovered in-session, solution seen, corrective
 * reviews) come back after this many days regardless of the felt rating. */
export const RELEARN_DAYS = 1;

export const defaultMemory = (): MemoryState => ({
  stability: 1,
  difficulty: 0.3,
  dueAt: null,
  reps: 0,
  lapses: 0,
  vNext: 0,
});

export const memOf = (mem: Record<string, MemoryState>, id: string): MemoryState =>
  mem[id] || defaultMemory();

const f1 = (x: number) => String(Math.round(x * 10) / 10);

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fdate(ts: number): string {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// fragile is checked before durable on purpose: an overdue durable reads fragile.
export function statusOf(m: MemoryState | undefined, now: number): Status {
  if (!m || m.reps === 0) return "new";
  const over = (now - (m.dueAt ?? 0)) / (m.stability * DAY);
  if (over > 0.5) return "fragile";
  if (m.reps >= 4 && m.stability >= 21) return "durable";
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
  | "lapsed";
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

// First-ever pass: due tomorrow, stability resets to the 1-day floor.
export function applyIntro(m: MemoryState, now: number): Applied {
  const dueAt = now + DAY;
  return {
    mem: { ...m, reps: 1, stability: 1, dueAt },
    outcome: {
      kind: "learned",
      detail: `first review tomorrow — ${fdate(dueAt)} · day one is where forgetting is fastest`,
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

export function applyReviewPass(m: MemoryState, opts: { easy: boolean; now: number }): Applied {
  const before = m.stability;
  let st = m.stability * (2.2 - 0.3 * m.difficulty);
  if (opts.easy) st *= 1.3;
  const stability = Math.round(st * 10) / 10;
  const dueAt = opts.now + stability * DAY;
  const gain = f1(stability - before);
  return {
    mem: { ...m, stability, reps: m.reps + 1, dueAt, vNext: m.vNext + 1 },
    outcome: {
      kind: "reviewPass",
      gain: `+${gain}d`,
      detail:
        `stability ${f1(before)}d → ${f1(stability)}d · next due ${fdate(dueAt)}` +
        (opts.easy ? " · easy ×1.3" : ""),
    },
  };
}

const lapseNumbers = (m: MemoryState) => ({
  stability: Math.max(0.5, Math.round(m.stability * 0.4 * 10) / 10),
  difficulty: Math.min(1, Math.round((m.difficulty + 0.15) * 100) / 100),
});

// lapse shortens, never resets — that distinction is the whole point. It also
// flags the concept for relearning: due tomorrow AND it must be completed
// again before the normal schedule resumes, not just "tomorrow and done".
export function applyLapse(m: MemoryState, now: number): Applied {
  const before = m.stability;
  const { stability, difficulty } = lapseNumbers(m);
  const dueAt = now + RELEARN_DAYS * DAY;
  return {
    mem: {
      ...m,
      lapses: m.lapses + 1,
      stability,
      difficulty,
      reps: m.reps + 1,
      dueAt,
      vNext: m.vNext + 1,
      relearn: true,
    },
    outcome: {
      kind: "lapsed",
      detail: `stability ${f1(before)}d → ${f1(stability)}d · difficulty +0.15 · due tomorrow — shortened, not reset · pass it once to rejoin the schedule`,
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
 * - unassisted first-attempt pass: full growth, easy ×1.3 (unchanged model)
 * - conceptual hint but still first-attempt: reduced flat growth ×1.3 — the
 *   easy rating is recorded elsewhere but cannot stretch the interval
 * - solution revealed: scheduled as a lapse ("felt easy" after reading the
 *   answer is not recall)
 * - failed attempts first, or hint code seen: relearning confirmed in-session —
 *   stability holds, but it comes back tomorrow to be re-proven
 * - concept in relearn (after "mark lapsed"): completing it without the
 *   solution is the corrective success that puts it back on the schedule;
 *   revealing the solution keeps it in relearn
 */
export function resolveReview(m: MemoryState, sig: ReviewSignals): Applied {
  if (m.relearn) return resolveCorrective(m, sig);
  if (sig.firstAttemptPass && sig.assistance === "none") {
    return applyReviewPass(m, { easy: sig.easy, now: sig.now });
  }
  if (sig.firstAttemptPass && sig.assistance === "conceptual_hint") {
    const before = m.stability;
    const stability = Math.round(m.stability * 1.3 * 10) / 10;
    const dueAt = sig.now + stability * DAY;
    return {
      mem: { ...m, stability, reps: m.reps + 1, dueAt, vNext: m.vNext + 1 },
      outcome: {
        kind: "reviewPass",
        gain: `+${f1(stability - before)}d`,
        detail: `recalled with a hint · stability ${f1(before)}d → ${f1(stability)}d · next due ${fdate(dueAt)} — hinted recall grows less, whatever it felt like`,
      },
    };
  }
  if (sig.assistance === "solution_revealed") {
    const before = m.stability;
    const { stability, difficulty } = lapseNumbers(m);
    const dueAt = sig.now + RELEARN_DAYS * DAY;
    return {
      mem: { ...m, stability, difficulty, lapses: m.lapses + 1, reps: m.reps + 1, dueAt, vNext: m.vNext + 1 },
      outcome: {
        kind: "relearned",
        detail: `solution revealed — scheduled as a lapse · stability ${f1(before)}d → ${f1(stability)}d · confirm it tomorrow, ${fdate(dueAt)}`,
      },
    };
  }
  // recovered in-session: failed attempts first, or leaned on hint code
  const dueAt = sig.now + RELEARN_DAYS * DAY;
  return {
    mem: { ...m, reps: m.reps + 1, dueAt, vNext: m.vNext + 1 },
    outcome: {
      kind: "relearned",
      detail:
        (sig.firstAttemptPass ? "passed after seeing hint code" : "recovered after failed attempts") +
        ` · stability holds at ${f1(m.stability)}d · confirm it tomorrow, ${fdate(dueAt)}`,
    },
  };
}

function resolveCorrective(m: MemoryState, sig: ReviewSignals): Applied {
  if (sig.assistance === "solution_revealed") {
    const dueAt = sig.now + RELEARN_DAYS * DAY;
    return {
      mem: { ...m, reps: m.reps + 1, dueAt, vNext: m.vNext + 1, relearn: true },
      outcome: {
        kind: "relearn",
        detail: `solution revealed — still relearning · due tomorrow, ${fdate(dueAt)}`,
      },
    };
  }
  const dueAt = sig.now + Math.max(RELEARN_DAYS, m.stability) * DAY;
  return {
    mem: { ...m, reps: m.reps + 1, dueAt, vNext: m.vNext + 1, relearn: false },
    outcome: {
      kind: "corrective",
      detail: `corrected — back on the schedule · stability ${f1(m.stability)}d · next due ${fdate(dueAt)}`,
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
export function nextStreak(streak: Streak, now: number): Streak {
  const today = localDayNumber(now);
  if (streak.last === today) return streak;
  if (streak.last === today - 1) return { count: streak.count + 1, last: today };
  return { count: 1, last: today };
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
