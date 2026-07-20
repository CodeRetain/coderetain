import type { Concept, MemoryState, Status, Streak } from "../types";

// The review engine, lifted out of the prototype component into pure functions.
// No React, no Date.now(): callers pass `now` so this stays testable and the
// demo clock (time-travel) works by offsetting a single value.
//
// This is deliberately the prototype's simplified SM-2-ish model, ported number
// for number. FSRS replaces it later (see docs/decisions.md) — same call shape.

export const DAY = 86_400_000;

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

export type OutcomeKind = "learned" | "practice" | "reviewPass" | "lapsed";
export interface Outcome {
  kind: OutcomeKind;
  detail: string;
  gain?: string;
}
export interface Applied {
  mem: MemoryState;
  outcome: Outcome;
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
    mem: { ...m, stability, reps: m.reps + 1, dueAt, vNext: (m.vNext + 1) % 2 },
    outcome: {
      kind: "reviewPass",
      gain: `+${gain}d`,
      detail:
        `stability ${f1(before)}d → ${f1(stability)}d · next due ${fdate(dueAt)}` +
        (opts.easy ? " · easy ×1.3" : ""),
    },
  };
}

// lapse shortens, never resets — that distinction is the whole point.
export function applyLapse(m: MemoryState, now: number): Applied {
  const before = m.stability;
  const stability = Math.max(0.5, Math.round(m.stability * 0.4 * 10) / 10);
  const difficulty = Math.min(1, Math.round((m.difficulty + 0.15) * 100) / 100);
  const dueAt = now + DAY;
  return {
    mem: {
      ...m,
      lapses: m.lapses + 1,
      stability,
      difficulty,
      reps: m.reps + 1,
      dueAt,
      vNext: (m.vNext + 1) % 2,
    },
    outcome: {
      kind: "lapsed",
      detail: `stability ${f1(before)}d → ${f1(stability)}d · difficulty +0.15 · due tomorrow — shortened, not reset`,
    },
  };
}

export function nextStreak(streak: Streak, now: number): Streak {
  const today = Math.floor(now / DAY);
  if (streak.last === today) return streak;
  if (streak.last === today - 1) return { count: streak.count + 1, last: today };
  return { count: 1, last: today };
}
