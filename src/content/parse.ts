import type {
  CompareOption,
  Debrief,
  Hint,
  LessonBlock,
  NamedTest,
  Orientation,
  Paragraph,
  QueueCall,
  Scene,
  Trace,
} from "../types";

// Output normalization for predict grading: trim, collapse runs.
export const norm = (s: string): string => s.trim().replace(/\s+/g, " ");

// Inline-code parser: backtick spans inside prose -> {plain|code} parts.
export const P = (paras: string[]): Paragraph[] =>
  paras.map((p) =>
    p
      .split("`")
      .map((s, i) => ({ s, code: i % 2 === 1, plain: i % 2 === 0 }))
      .filter((x) => x.s.length > 0),
  );

// Lesson-body builder: strings become prose paragraphs (backtick spans
// parsed as inline code). Object entries, by shape:
//   { code }                       display snippet
//   { code, expected }             predict-first snippet (output revealed on click)
//   { run }                        snippet with a Run button (executes in the sandbox)
//   { model }                      the lesson's named mental model, one line
//   { pitfall, paras, code?, expected? }   warning callout, always open
//   { deepdive, paras, code?, expected? }  collapsed aside, expanded on demand
//   { table, head, rows }          a worked trace laid out in rows; `table` is its caption
//   { scene }                      an illustration that moves step by step; opens the lesson
//   { trace }                      code stepped line by line beside the state it changes
//   { queue, start }               set calls to rewrite, predict and walk
// Every declared `expected`, on a reveal or a callout, is calibrated by the
// selftest, and run blocks must execute cleanly. Callout code without
// `expected` is display-only: pitfalls use it for code that throws.
export type LessonInput =
  | string
  | { code: string; expected?: string[] }
  | { run: string }
  | { model: string }
  | { pitfall: string; paras: string[]; code?: string; expected?: string[] }
  | { deepdive: string; paras: string[]; code?: string; expected?: string[] }
  | { table: string; head: string[]; rows: string[][] }
  | { scene: Scene }
  | { trace: Trace }
  | { queue: QueueCall[]; start: number };

export const L = (blocks: LessonInput[]): LessonBlock[] =>
  blocks.map((b): LessonBlock => {
    if (typeof b === "string") return { kind: "p", parts: P([b])[0] };
    if ("model" in b) return { kind: "model", parts: P([b.model])[0] };
    if ("table" in b)
      return {
        kind: "table",
        caption: P([b.table])[0],
        head: P(b.head),
        rows: b.rows.map((r) => P(r)),
      };
    if ("scene" in b) return { kind: "scene", ...b.scene };
    if ("trace" in b) return { kind: "trace", ...b.trace };
    if ("queue" in b) return { kind: "queue", start: b.start, calls: b.queue };
    if ("run" in b) return { kind: "run", code: b.run };
    if ("pitfall" in b)
      return {
        kind: "callout",
        tone: "pitfall",
        title: b.pitfall,
        paras: P(b.paras),
        code: b.code || null,
        expected: b.expected ?? null,
      };
    if ("deepdive" in b)
      return {
        kind: "callout",
        tone: "deepdive",
        title: b.deepdive,
        paras: P(b.paras),
        code: b.code || null,
        expected: b.expected ?? null,
      };
    if (b.expected) return { kind: "reveal", code: b.code, expected: b.expected };
    return { kind: "code", code: b.code };
  });

/** Orientation builder: the on-ramp above the lesson body. `terms` are
 * [term, definition] pairs, and both prose fields take backtick spans like
 * everything else. */
export const ORI = (o: {
  hook: string;
  what: string;
  terms?: [string, string][];
}): Orientation => ({
  hook: P([o.hook])[0],
  what: P([o.what])[0],
  terms: (o.terms ?? []).map(([term, def]) => ({ term, def: P([def])[0] })),
});

export const H = (label: string, paras: string[], code?: string): Hint => ({
  label,
  paras: P(paras),
  code: code || null,
  hasCode: !!code,
});

export const T = (name: string, code: string): NamedTest => ({ name, code });

/** Debrief / expert-explanation builder: prose paragraphs plus the expert's
 * code, when there is one. Debrief code on an editor item is calibrated by the
 * selftest — it must pass the item's own suite. */
export const D = (paras: string[], code?: string): Debrief => ({
  paras: P(paras),
  code: code || null,
});

/** Compare-item option: a claim about the two versions. Exactly one option per
 * item carries `correct` — enforced by the selftest. */
export const O = (id: string, text: string, correct?: boolean): CompareOption => ({
  id,
  text: P([text])[0],
  ...(correct ? { correct: true } : {}),
});
