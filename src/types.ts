// Domain types shared across content, engine, and the views.
// The prototype was untyped; these are the shapes it actually used.

/** A run of prose: either plain text or an inline `code` span. */
export interface Part {
  s: string;
  plain: boolean;
  code: boolean;
}

export type Paragraph = Part[];

/** A lesson-body block. Beyond prose and display snippets: `model` names the
 * lesson's mental model in one line; `reveal` hides calibrated output behind a
 * predict-first click; `run` executes in the sandbox on demand; `callout` is a
 * pitfall box (always open) or a deep-dive (collapsed until asked). */
export type LessonBlock =
  | { kind: "p"; parts: Paragraph }
  | { kind: "code"; code: string }
  | { kind: "model"; parts: Paragraph }
  | { kind: "reveal"; code: string; expected: string[] }
  | { kind: "run"; code: string }
  | { kind: "callout"; tone: "pitfall" | "deepdive"; title: string; paras: Paragraph[]; code: string | null };

export interface Hint {
  label: string;
  paras: Paragraph[];
  code: string | null;
  hasCode: boolean;
}

export interface NamedTest {
  name: string;
  code: string;
}

export type ItemKind = "fix" | "write" | "predict" | "cloze" | "debug";

interface ItemBase {
  key: string;
  kind: ItemKind;
  kindLabel: string;
  title: string;
  fileLabel: string;
  paras: Paragraph[];
  hints: Hint[];
}

export interface EditorItem extends ItemBase {
  kind: "fix" | "write" | "cloze" | "debug";
  stub: string;
  solution: string;
  tests: NamedTest[];
}

export interface PredictItem extends ItemBase {
  kind: "predict";
  code: string;
  expected: string[];
  tests: never[];
}

export type Item = EditorItem | PredictItem;

/** Which track a concept belongs to. Drives the grouped home view. */
export type TrackId = "js" | "react" | "vue" | "ts";

export interface Concept {
  id: string;
  num: string;
  track: TrackId;
  title: string;
  short: string;
  lessonTitle: string;
  lessonBody: LessonBlock[];
  example: string;
  intro: Item;
  variants: [Item, Item, ...Item[]];
}

/** Per-concept memory record. Defaults live in engine/scheduler. */
export interface MemoryState {
  stability: number;
  difficulty: number;
  dueAt: number | null;
  reps: number;
  lapses: number;
  vNext: number;
  /** Set by "mark lapsed": the concept must be completed again (corrective
   * success) before it rejoins the normal schedule. Absent means false. */
  relearn?: boolean;
}

/** How much help the hint ladder gave before an item was completed, derived
 * from which tiers were revealed — never self-reported. */
export type AssistanceLevel = "none" | "conceptual_hint" | "code_hint" | "solution_revealed";

/**
 * One line in the append-only review log. Records are immutable once written —
 * this history is what a future FSRS migration calibrates against, so it must
 * describe what actually happened, not what the scheduler credited.
 *
 * `scheduledIntervalDays` is the interval this review scheduled (dueAt − now);
 * `actualDelayDays` is how late the review ran against its own due date
 * (now − previous dueAt, negative when early). Chained, the two reconstruct
 * every real inter-review gap.
 */
export interface ReviewRecord {
  ts: number;
  conceptId: string;
  variantId: string;
  firstAttemptResult: "pass" | "fail";
  attempts: number;
  assistanceLevel: AssistanceLevel;
  rating: "easy" | "hard" | null;
  elapsedMs: number;
  scheduledIntervalDays: number;
  actualDelayDays: number | null;
}

export type Status = "new" | "learning" | "fragile" | "durable";

export interface TestResult {
  name: string;
  pass: boolean;
  expected?: string;
  actual?: string;
  error?: string;
  label?: string | null;
  logs?: string[];
  predict?: boolean;
}

export interface Streak {
  count: number;
  last: number | null;
}
