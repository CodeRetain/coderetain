import type { Item, Misconception, ReviewRecord, TestResult } from "../types";

/**
 * Why the learner is wrong, when the content can say.
 *
 * FSRS answers when to review and nothing more. "Incorrect." is the least
 * useful true sentence a grader can produce, and the gap between it and "this
 * looks like the belief that effects see the latest render's values" is the
 * difference between a retry and a correction.
 *
 * Everything here is pure and reads only the evidence an attempt already left:
 * the graded results, the typed prediction, the selected claim. Nothing infers
 * from timing, hint use, or how many attempts it took — those are measurements
 * of effort, and effort does not identify a belief.
 *
 * The hard rule is not overdiagnosing. A wrong answer usually means "not sure",
 * and telling someone they hold a specific misconception they do not is worse
 * than saying nothing: it teaches them a wrong thing about themselves. So a
 * match is `confident` only when the evidence is decisive, and the caller
 * hedges the copy when it is not.
 */
export interface MisconceptionHit {
  id: string;
  note: string;
  fix: string;
  /** The evidence pins this belief and no other. False → "Possible issue:". */
  confident: boolean;
}

/** What an attempt left behind, in the shapes the three kinds produce. */
export interface Evidence {
  /** graded rows, for the editor kinds and for predict (one row per line) */
  results?: TestResult[] | null;
  /** the compare claim that was selected */
  optionId?: string | null;
  /** the learner's prediction, already normalized the way the grader does */
  predicted?: string[] | null;
}

const sameLines = (a: string[], b: string[]) =>
  a.length === b.length && a.every((s, i) => s === b[i]);

const failingNames = (results: TestResult[]): string[] =>
  results.filter((r) => !r.pass).map((r) => r.name);

/**
 * Does this misconception's evidence fit?
 *
 * Returns null for no fit, or whether the fit is decisive. A `failing` claim
 * fits when every test it names failed; it is decisive only when those are the
 * *only* failures — a suite that is red all over says "did not get there", not
 * "believes this one specific thing".
 */
function fit(m: Misconception, ev: Evidence): { confident: boolean } | null {
  switch (m.match.kind) {
    case "output": {
      const mine = ev.predicted;
      if (!mine || mine.length === 0) return null;
      return sameLines(mine, m.match.lines) ? { confident: true } : null;
    }
    case "option": {
      if (!ev.optionId) return null;
      return ev.optionId === m.match.optionId ? { confident: true } : null;
    }
    case "failing": {
      const results = ev.results;
      if (!results || results.length === 0) return null;
      const failed = failingNames(results);
      if (failed.length === 0) return null;
      const named = m.match.tests;
      if (!named.every((n) => failed.includes(n))) return null;
      return { confident: failed.length === named.length };
    }
  }
}

/**
 * The belief a miss points at, or null.
 *
 * When more than one fits, the first authored wins and the hit is downgraded to
 * unconfident whatever each one claimed on its own: two explanations for one
 * answer is exactly the ambiguity the hedge exists for.
 */
export function matchMisconception(it: Item, ev: Evidence): MisconceptionHit | null {
  const candidates = (it.misconceptions ?? [])
    .map((m) => ({ m, f: fit(m, ev) }))
    .filter((x): x is { m: Misconception; f: { confident: boolean } } => x.f !== null);
  if (candidates.length === 0) return null;
  const { m, f } = candidates[0];
  return {
    id: m.id,
    note: m.note,
    fix: m.fix,
    confident: f.confident && candidates.length === 1,
  };
}

/** Every misconception the curriculum can name, by id — for recurrence lookups
 * and for the targeted-practice search. */
export function misconceptionIndex(
  items: Iterable<Item>,
): Map<string, { itemKeys: string[]; note: string; fix: string }> {
  const index = new Map<string, { itemKeys: string[]; note: string; fix: string }>();
  for (const it of items) {
    for (const m of it.misconceptions ?? []) {
      const entry = index.get(m.id);
      if (entry) entry.itemKeys.push(it.key);
      else index.set(m.id, { itemKeys: [it.key], note: m.note, fix: m.fix });
    }
  }
  return index;
}

/**
 * How many times this belief has been recorded, across the whole log.
 *
 * Counted from the append-only history rather than a counter, so it survives
 * cross-tab merges, import/export and pruning for free — and so it can never
 * disagree with the records it is a summary of.
 */
export function misconceptionCount(log: ReviewRecord[], id: string): number {
  let n = 0;
  for (const r of log) if (r.misconception === id) n += 1;
  return n;
}

/** Beliefs seen more than once, commonest first. The mistake log's ordering. */
export function recurringMisconceptions(
  log: ReviewRecord[],
): Array<{ id: string; count: number; lastAt: number }> {
  const seen = new Map<string, { count: number; lastAt: number }>();
  for (const r of log) {
    if (!r.misconception) continue;
    const e = seen.get(r.misconception);
    if (e) {
      e.count += 1;
      e.lastAt = Math.max(e.lastAt, r.ts);
    } else {
      seen.set(r.misconception, { count: 1, lastAt: r.ts });
    }
  }
  return [...seen.entries()]
    .filter(([, e]) => e.count > 1)
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt);
}
