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
 * predict-first click; `run` executes in the sandbox on demand; `table` lays
 * out a worked trace (a queue walked step by step, a type at each branch) a
 * learner reads row by row instead of parsing it from prose; `callout` is a
 * pitfall box (always open) or a deep-dive (collapsed until asked). */
export type LessonBlock =
  | { kind: "p"; parts: Paragraph }
  | { kind: "code"; code: string }
  | { kind: "model"; parts: Paragraph }
  | { kind: "reveal"; code: string; expected: string[] }
  | { kind: "run"; code: string }
  | { kind: "table"; caption: Paragraph; head: Paragraph[]; rows: Paragraph[][] }
  | ({ kind: "scene" } & Scene)
  | ({ kind: "trace" } & Trace)
  | ({ kind: "queue" } & QueueSetup)
  | {
      kind: "callout";
      tone: "pitfall" | "deepdive";
      title: string;
      paras: Paragraph[];
      code: string | null;
      /** Declared output of `code`, revealed on demand and calibrated by the
       * selftest. Null leaves the code display-only, which is how a pitfall
       * shows code that throws or does not compile. */
      expected: string[] | null;
    };

/** One drawn part of a scene. Coordinates are in a 360-wide picture: the top
 * left of a box, the middle of anything else. */
export interface SceneItem {
  id: string;
  kind: "box" | "chip" | "text" | "dot" | "pointer";
  x: number;
  y: number;
  w?: number;
  h?: number;
  title?: string;
  value?: string;
  caption?: string;
  /** A quieter box, for a place other parts move through. */
  soft?: boolean;
  /** Drawn as a page, with its title across the top. */
  window?: boolean;
  /** A light that `on` switches. */
  lamp?: boolean;
  hidden?: boolean;
}

/** A line between two parts, drawn while it is `on`. */
export interface SceneWire {
  id: string;
  d: string;
}

/** What a step changes about one part. It stays that way until changed again. */
export interface SceneChange {
  to?: [number, number];
  value?: string;
  shown?: boolean;
  dim?: boolean;
  on?: boolean;
  /** On, and it should not be. */
  leaked?: boolean;
}

export interface SceneStep {
  /** Names the step in the output of `probe`. */
  id?: string;
  note: string;
  set?: Record<string, SceneChange>;
  /** Parts this step is about. */
  lit?: string[];
}

export interface SceneView {
  /** What the reader picks it by, when a scene has more than one. */
  name?: string;
  /** The program drawn, reporting parts as `step-id | part: what it shows`. */
  probe: string;
  steps: SceneStep[];
}

/** An illustration that moves one step at a time. It opens the lesson. */
export interface Scene {
  title: string;
  /** What the picture is of, for someone who can't see it. */
  label: string;
  height: number;
  items: SceneItem[];
  wires: SceneWire[];
  views: SceneView[];
}

/** One named panel beside a trace's code. `scope` holds a render's variables,
 * `queue` a list of entries, `screen` the button the learner clicks. */
export interface TraceLane {
  id: string;
  label: string;
  show: "scope" | "queue" | "value" | "screen";
  /** What reads this lane, shown under its value. */
  tag?: string;
}

export interface TraceStep {
  /** Names the step in the output of `probe`. */
  id?: string;
  /** 1-based line of `code`. Absent when React, not the component, is acting. */
  line?: number;
  /** Index into `phases`. */
  phase: number;
  note: string;
  /** Lanes this step changes. A lane keeps its value until a step sets it. */
  set?: Record<string, string | string[]>;
  /** Lanes this step reads. */
  lit?: string[];
  logs?: string[];
  /** The learner moves on by clicking the button on the screen lane. */
  click?: boolean;
}

/** A program walked one step at a time beside the state each step changes. */
export interface Trace {
  code: string;
  /** Hidden from the learner; appended to `code` to run it. */
  harness: string;
  /** The same component, reporting lanes as `step-id | lane: value`. */
  probe: string;
  phases: string[];
  lanes: TraceLane[];
  steps: TraceStep[];
}

export type QueueForm = "value" | "captured" | "updater";
export interface QueueCall {
  form: QueueForm;
  n: number;
}
/** Set calls the learner can rewrite and reorder before predicting the result. */
export interface QueueSetup {
  start: number;
  calls: QueueCall[];
}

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

export type ItemKind = "fix" | "write" | "predict" | "cloze" | "debug" | "compare";

/**
 * Evidence that identifies one specific wrong belief, by what the item can
 * observe. FSRS answers when to review; nothing in it answers why the learner
 * is wrong, and "Incorrect." is the least useful true sentence available.
 *
 * - `output`: the exact wrong console output a predict item produces when this
 *   belief is held. Whole list, in order, normalized the way the grader does.
 * - `option`: the compare claim someone holding this belief picks.
 * - `failing`: the tests that fail. Named, so a rewritten suite breaks the
 *   claim loudly instead of silently matching nothing.
 */
export type MisconceptionMatch =
  | { kind: "output"; lines: string[] }
  | { kind: "option"; optionId: string }
  | { kind: "failing"; tests: string[] };

/**
 * One named wrong belief an item can catch.
 *
 * `id` is stable and curriculum-unique, because recurrence is counted by it
 * across the review log — renaming one loses a learner's history with it. It is
 * the same discipline as `TrackObjective.id` and for the same reason.
 *
 * `note` is what the learner is told, phrased as the belief rather than as a
 * correction: "effects see the latest render's values" is a thing someone
 * thinks, and naming it is what makes the correction land.
 */
export interface Misconception {
  id: string;
  match: MisconceptionMatch;
  note: string;
  /** The correction, one or two sentences. Shown with the note. */
  fix: string;
}

interface ItemBase {
  key: string;
  /** Content revision of this item. Bump it when a rewrite changes what a
   * saved draft means — stub, tests, or expected output — so stale drafts stop
   * auto-loading (they're kept as recoverable text instead). Absent means 1;
   * read through `itemVersion()` in content/concepts. */
  version?: number;
  kind: ItemKind;
  kindLabel: string;
  title: string;
  /**
   * What to call this item once the learner knows the concept well enough that
   * naming it would do the retrieval for them (`challengeCue` in
   * content/concepts, tier `durable`).
   *
   * Optional, and the fallback is deliberately generic rather than the authored
   * `title`: titles are written to orient someone meeting the material, so most
   * of them name the mechanism. Author one where a blind item can still be given
   * a useful, non-leaking name — "Fix the unnecessary requests" says what to do
   * without saying it is about referential identity.
   */
  blindTitle?: string;
  fileLabel: string;
  /** Compiler flags and type-level checks, read by the 'typescript' runtime;
   * ignored under 'worker-js'. Absent means the TsSpec defaults. */
  ts?: TsSpec;
  paras: Paragraph[];
  hints: Hint[];
  /** Track objectives this item measures, by `TrackObjective.id`. Optional in
   * the type because most items are practice on one concept and the concept's
   * own `meta.objectives` already say what they are for. Checkpoint items are
   * where it matters and where the structure tests require it: a checkpoint
   * exists to prove the track's promises, so each of its items has to name
   * which promise it is proving. */
  assesses?: string[];
  /**
   * Wrong beliefs this item can name from the evidence a miss leaves behind.
   *
   * Checkpoint items only for now, and deliberately: they are cumulative and
   * least cued, so a specific wrong answer there is the strongest signal in the
   * curriculum about what someone actually believes. On a lesson variant the
   * same wrong output usually means "has not read the lesson yet".
   */
  misconceptions?: Misconception[];
}

/** Post-pass "compare with an expert solution" panel. `code` is the expert's
 * version — when present it must pass the item's own suite, calibrated by the
 * selftest, so the panel can never present a solution that doesn't hold. */
export interface Debrief {
  paras: Paragraph[];
  code: string | null;
}

export interface EditorItem extends ItemBase {
  kind: "fix" | "write" | "cloze" | "debug";
  stub: string;
  solution: string;
  tests: NamedTest[];
  debrief?: Debrief;
}

export interface PredictItem extends ItemBase {
  kind: "predict";
  code: string;
  expected: string[];
  tests: never[];
}

/** One of a compare item's two versions. `throws` declares the side is
 * expected to error — throw at runtime or, on the 'typescript' runtime, fail
 * to compile. The selftest executes both sides and requires error presence to
 * match the flag, so every claim a compare item makes about its code is real. */
export interface CompareSide {
  label: string;
  code: string;
  throws?: boolean;
}

export interface CompareOption {
  /** Stable id; the learner's selection persists under the item's draft key. */
  id: string;
  text: Paragraph;
  correct?: boolean;
}

/** Two versions of the same code plus claims about them. Graded locally —
 * pick the option whose claim holds; exactly one is correct (selftest). The
 * expert explanation reveals only after a correct answer. */
export interface CompareItem extends ItemBase {
  kind: "compare";
  a: CompareSide;
  b: CompareSide;
  options: CompareOption[];
  explain: Debrief;
  tests: never[];
}

export type Item = EditorItem | PredictItem | CompareItem;

/** The kinds that put code in the editor and grade by running a suite. */
export const isEditorItem = (it: Item): it is EditorItem =>
  it.kind !== "predict" && it.kind !== "compare";

/** Every track id, in curriculum order. The type is derived from the array so
 * that a track cannot exist for the type checker and not for the runtime
 * guards that validate persisted and URL input. */
export const TRACK_IDS = ["js", "react", "vue", "ts"] as const;

/** Which track a concept belongs to. Drives the grouped home view. */
export type TrackId = (typeof TRACK_IDS)[number];

/** How demanding a concept is for someone meeting the material again —
 * remember the audience has learned it before at least once. */
export type Difficulty = "foundational" | "intermediate" | "advanced";

/** Where a concept's items execute and get graded. 'worker-js' runs the code
 * as plain JavaScript in the sandbox worker; 'typescript' type-checks it with
 * the real TypeScript compiler first (in its own worker) and only then runs
 * the emitted JS through the same sandbox; 'react' and 'vue' run it against
 * the real framework — React's own reconciler, Vue's own reactivity and
 * scheduler — in the framework worker, with JSX transpiled by the same
 * compiler on the way in. The planned 'dom' adapter is sketched in
 * docs/SANDBOX.md and arrives as another value here, not as a schema change. */
export type RuntimeId = "worker-js" | "typescript" | "react" | "vue" | "dom";

/**
 * One compiler diagnostic, positioned in the learner's own file. Produced by
 * the 'typescript' runtime, carried on every RunResult, and read twice: the
 * results dock prints `formatted`, the editor turns line/col/length into an
 * inline marker. `line` is 0 when the compiler had no position for it.
 */
export interface CodeDiagnostic {
  code: number;
  message: string;
  /** 1-based line and column in the learner's file. */
  line: number;
  col: number;
  /** Characters the diagnostic covers, from that position. */
  length: number;
  /** Editor-style: file(line,col): error TScode: message. */
  formatted: string;
}

/** One type-level expectation graded by the 'typescript' runtime. */
export type TsCheck =
  | { kind: "no-errors" }
  /** The file must be rejected, and only for this reason: every error has to
   * carry `code` and a message containing `message`. Anything else means the
   * learner broke something other than what the item asks about. */
  | { kind: "diagnostic"; code: number; message: string; label?: string }
  | { kind: "inferred-type"; decl: string; expected: string }
  | { kind: "emit"; includes?: string[]; excludes?: string[]; label?: string };

/** Compiler configuration and type-level checks for a 'typescript'-runtime
 * item. Absent fields take the defaults: target es2020, lib [target],
 * strict true, checks [{ kind: 'no-errors' }]. */
export interface TsSpec {
  target?:
    | "es5"
    | "es2015"
    | "es2016"
    | "es2017"
    | "es2018"
    | "es2019"
    | "es2020"
    | "es2021"
    | "es2022";
  lib?: string[];
  strict?: boolean;
  checks?: TsCheck[];
}

/** The on-ramp a lesson body assumes and never supplies: `hook` is the bug the
 * reader has already lived, `what` defines the concept in words someone a step
 * below the lesson already has, and `terms` covers every term of art the body
 * uses before defining it. Objectives and prerequisite links are not duplicated
 * here — the lesson view composes those from `meta`. */
export interface Orientation {
  hook: Paragraph;
  what: Paragraph;
  terms: { term: string; def: Paragraph }[];
}

/** Authoring metadata. `prerequisites` are concept ids and stay within the
 * concept's own track — they gate, and gating is per-track. Dependence that
 * crosses a track boundary is `recommends`, which only ever advises. */
export interface ConceptMeta {
  prerequisites: string[];
  /** Cross-track "helpful before this". Soft: it never gates a concept. */
  recommends?: string[];
  objectives: string[];
  difficulty: Difficulty;
  runtime: RuntimeId;
  tags: string[];
}

export interface Concept {
  id: string;
  num: string;
  track: TrackId;
  title: string;
  short: string;
  /** A cumulative checkpoint: its items deliberately mix several earlier
   * concepts (named in meta.prerequisites, which gate it like any concept).
   * Every item of a checkpoint counts toward the "cumulative" mix bucket
   * regardless of its mechanical kind. */
  checkpoint?: true;
  /** A checkpoint for one SECTION rather than the whole track: last concept of
   * its section, gated on the section's other concepts, items that mix them.
   *
   * Deliberately a separate flag from `checkpoint`. That one means "the track's
   * one summative assessment" and several tests key off there being exactly one
   * per track; a section checkpoint is the same idea at a smaller scale and
   * must not be counted as the track's. What they share is the mix bucket and
   * how they are shown. */
  sectionCheckpoint?: true;
  meta: ConceptMeta;
  lessonTitle: string;
  orientation: Orientation;
  lessonBody: LessonBlock[];
  example: string;
  intro: Item;
  variants: [Item, Item, ...Item[]];
}

/**
 * One thing a track promises you will be able to do, with a stable id.
 *
 * The ids are forever. Content points at them from `ItemBase.assesses`, which
 * is how "this track claims X" and "something actually measures X" become the
 * same question a test can ask. Renaming one silently unassesses whatever
 * referenced it, so they are deliberately boring: `<trackId>.<slug>`.
 *
 * Track-level, not concept-level. `ConceptMeta.objectives` stay prose — they
 * are lesson-scoped, nothing references them, and nothing needs to.
 */
export interface TrackObjective {
  id: string;
  text: string;
}

/** One group of lessons in a track's syllabus. Sections ARE the display order:
 * `num` stayed a stable internal sort key when the course layer arrived, so a
 * track can teach in a different order than it was authored in. */
export interface TrackSection {
  title: string;
  /** One sentence: what this section makes you able to do. */
  goal: string;
  /** Ordered concept ids. Every concept of the track appears exactly once
   * across its sections — enforced by src/content/meta.test.ts. */
  conceptIds: string[];
}

/**
 * Per-concept memory record. Defaults live in engine/scheduler.
 *
 * `stability` and `difficulty` are FSRS-6 quantities as of schema v3.
 * Stability is days-until-90%-recall and means roughly what it did under the
 * old SM-2-ish model; **difficulty changed scale**, from 0–1 to FSRS's 1–10,
 * and v2 records are converted on load. Anything reading `difficulty` for
 * display has to know which it is holding — there is no way to tell from the
 * number alone, since 1 is valid on both scales.
 */
export interface MemoryState {
  /** Days until recall probability falls to 90%. 0 means never reviewed. */
  stability: number;
  /** FSRS difficulty, 1–10. 0 means never reviewed. */
  difficulty: number;
  dueAt: number | null;
  /** When the last review happened. FSRS schedules on elapsed time since the
   * previous review, which the old model never needed to store — it is
   * reconstructed for v2 records as `dueAt - stability` days. */
  lastReview?: number | null;
  reps: number;
  lapses: number;
  vNext: number;
  /** Set by "mark lapsed": the concept must be completed again (corrective
   * success) before it rejoins the normal schedule. Absent means false. */
  relearn?: boolean;
  /** When this record last changed, for cross-tab reconciliation. Two tabs that
   * both reviewed a concept can now keep the later side's stability and
   * difficulty together rather than merging them field by field into a state
   * neither tab ever held. Absent in records written before v3. */
  updatedAt?: number;
}

/** How much help the hint ladder gave before an item was completed, derived
 * from which tiers were revealed — never self-reported. */
export type AssistanceLevel =
  "none" | "conceptual_hint" | "code_hint" | "solution_revealed";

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
  /** Stable identity, so the same review read by two tabs merges to one line
   * instead of two. Stamped on write; absent in records that predate it. */
  id?: string;
  /**
   * Which build wrote this record, and therefore how far it can be trusted.
   *
   * Absent means it was written before the review-integrity fixes of July 2026,
   * when a completed item could hand its own answer back on the next rotation
   * and a run could outlive the item it was grading. Both produced records that
   * claim unassisted first-attempt recall and are indistinguishable from the
   * real thing by content. The log is append-only, so those records cannot be
   * corrected — they can only be labelled by what is missing from them.
   *
   * Calibration reads this and nothing else: see `calibrationSet` in
   * state/calibration.
   */
  provenance?: "verified";
  ts: number;
  conceptId: string;
  variantId: string;
  /** Content version of the item that was reviewed — a rewritten challenge is
   * a different measurement instrument, and calibration must be able to tell.
   * Absent in records written before content versioning (reads as 1). */
  itemVersion?: number;
  /**
   * The misconception the first graded attempt matched, if any — by
   * `Misconception.id`. Absent means the attempt passed, or missed in a way no
   * authored belief explains.
   *
   * The log is where recurrence is counted from, so this is the field that
   * turns "wrong again" into "the same wrong thing again". Additive and
   * optional: records written before it read as absent, which is correct.
   */
  misconception?: string;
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
