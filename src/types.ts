// Domain types shared across content, engine, and the views.
// The prototype was untyped; these are the shapes it actually used.

/** A run of prose: either plain text or an inline `code` span. */
export interface Part {
  s: string;
  plain: boolean;
  code: boolean;
}

export type Paragraph = Part[];

/** A lesson-body block: a prose paragraph or a display code snippet. */
export type LessonBlock =
  | { kind: "p"; parts: Paragraph }
  | { kind: "code"; code: string };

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
