import { Again, Easy, Good, Hard, type Grade } from "./fsrs";
import type { AssistanceLevel } from "../types";

// Turning a coding session into an FSRS grade.
//
// This is the one piece of the scheduler that is ours rather than FSRS's, and
// it is where the product's opinion lives. FSRS expects Again/Hard/Good/Easy —
// in Anki, four buttons the learner presses about how it felt. We don't have
// those buttons, and we shouldn't: how recall *felt* after you've already seen
// the answer is not evidence about recall.
//
// So the grade is derived from what actually happened. The rule the old SM-2
// scheduler ran on carries over unchanged, because it was the right rule:
//
//     the scheduler measures recall, not eventual success
//
// Everything below is that sentence in code. An item you eventually got right
// after reading the solution is a *failure to recall* followed by some useful
// relearning, and it is scheduled as one.

/** What the session looked like. `easy` is the learner's own rating and is the
 * only self-reported input — it can promote a clean pass to Easy, but it can
 * never rescue a session that needed help. */
export interface GradeSignals {
  firstAttemptPass: boolean;
  assistance: AssistanceLevel;
  easy: boolean;
  /** "Mark lapsed" — an explicit give-up, before or instead of an attempt. */
  gaveUp?: boolean;
}

/**
 * Map a session onto an FSRS grade.
 *
 * | session                                   | grade |
 * |-------------------------------------------|-------|
 * | gave up                                   | Again |
 * | solution revealed                         | Again |
 * | failed the first attempt                  | Again |
 * | passed first try, but saw hint *code*     | Again |
 * | passed first try, after a conceptual hint | Hard  |
 * | passed first try unaided                  | Good  |
 * | passed first try unaided, rated easy      | Easy  |
 *
 * Three of those collapse to Again, which is the point: reading the solution,
 * failing and retrying, and copying hint code are all "could not produce this
 * from memory today". FSRS is built to handle that honestly — a lapse shortens
 * the interval in proportion to how well-established the memory was, rather
 * than resetting it — so there is no need to invent softer categories the way
 * the SM-2 model did with its separate "relearning" branch.
 *
 * The conceptual-hint case is the interesting one. A nudge that carries no code
 * ("what does `this` bind to here?") leaves the learner to produce the answer,
 * so it is a real if shaky recall: Hard, which grows the interval a little and
 * pushes difficulty up. Anything that showed them code is Again.
 */
export function gradeOf(sig: GradeSignals): Grade {
  if (sig.gaveUp) return Again;
  if (sig.assistance === "solution_revealed" || sig.assistance === "code_hint") return Again;
  if (!sig.firstAttemptPass) return Again;
  if (sig.assistance === "conceptual_hint") return Hard;
  return sig.easy ? Easy : Good;
}

/** True when the grade represents a failure to recall, whatever the learner
 * eventually managed. Used for lapse counting and for the "relearning" label
 * the UI shows. */
export function isLapse(g: Grade): boolean {
  return g === Again;
}

/** Human-readable, for the outcome line under a completed challenge. Kept next
 * to the mapping so the explanation can't drift from the rule. */
export function gradeReason(sig: GradeSignals): string {
  if (sig.gaveUp) return "marked lapsed";
  if (sig.assistance === "solution_revealed") return "solution revealed";
  if (sig.assistance === "code_hint") return "hint code seen";
  if (!sig.firstAttemptPass) return "passed after failed attempts";
  if (sig.assistance === "conceptual_hint") return "recalled with a conceptual hint";
  return sig.easy ? "recalled unaided, rated easy" : "recalled unaided";
}

export const GRADE_NAMES: Record<Grade, string> = {
  [Again]: "Again",
  [Hard]: "Hard",
  [Good]: "Good",
  [Easy]: "Easy",
};
