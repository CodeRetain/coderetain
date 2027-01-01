// Candidate finder for the editorial standard (docs/EDITORIAL-STANDARD.md).
//
// Every check here produces a list for a person to review, never a verdict:
// a metaphor can be the right call and a four-line predict can be the right
// size. That is why this is a report and not a test. What the report is for
// is turning "the curriculum reads badly" into a numbered work list, and
// making a rewrite's effect on that list visible in its pull request.

import type { Concept, Item, Paragraph, Part } from "../src/types";
import type { TrackMeta } from "../src/content/concepts";

/**
 * House coinages the standard retires from learner-facing text, with the
 * plain wording to use instead. Each pattern is a candidate, not a ban: the
 * reviewer decides whether a hit is a retired metaphor or an ordinary word.
 */
export const RETIRED_TERMS: { pattern: RegExp; term: string; instead: string }[] = [
  {
    pattern: /\bbox(?:es)?\b/i,
    term: "box",
    instead: "the ref object / the variable / the state value",
  },
  { pattern: /\bwires?\b/i, term: "wire", instead: "the reactive read / the dependency" },
  { pattern: /\bphotocop/i, term: "photocopy", instead: "a copy of the value" },
  {
    pattern: /\bdownload/i,
    term: "download",
    instead: "a copy of the value (primitive) or of the reference (object)",
  },
  {
    pattern: /\bfrozen\b|\bfreezes?\b/i,
    term: "frozen",
    instead: "captured at creation / not updated",
  },
  {
    pattern: /\blie[sd]?\b|\bliars?\b|\blying\b/i,
    term: "lies",
    instead: "state what the code actually does",
  },
  { pattern: /\bquacks?\b/i, term: "quacks", instead: "structural type compatibility" },
  {
    pattern: /trigger-happy/i,
    term: "trigger-happy",
    instead: "runs more often than intended",
  },
  { pattern: /\bbites?\b/i, term: "bites", instead: "causes a bug / fails" },
  {
    pattern: /\b(?:new )?outfit\b|\bclothes\b/i,
    term: "in a new outfit",
    instead: "the same mechanism in <context>",
  },
  {
    pattern: /\btwo faces\b|\bwith \w+ faces\b/i,
    term: "faces",
    instead: "shares one variable",
  },
  { pattern: /\bkills?\b/i, term: "kills", instead: "breaks / disconnects" },
  {
    pattern: /\bstrands?\b|\bstranded\b/i,
    term: "strands",
    instead: "leaves pointing at the old value",
  },
  {
    pattern: /\bin silence\b|\bsilently\b/i,
    term: "silently",
    instead: "without an error or warning",
  },
  { pattern: /\bimpersonat/i, term: "impersonates", instead: "also passes the check" },
  {
    pattern: /\bload-bearing\b/i,
    term: "load-bearing",
    instead: "required / significant",
  },
  { pattern: /\barray verbs?\b/i, term: "array verbs", instead: "array methods" },
  { pattern: /\bmechanics\b/i, term: "mechanics", instead: "concepts / behavior" },
];

/** A predict whose expected output runs longer than this is a candidate for
 * transcription rather than prediction. */
export const PREDICT_LINE_LIMIT = 3;

/** The same paragraph in at least this many items is boilerplate that belongs
 * in the interface, once, rather than in every item. */
export const BOILERPLATE_MIN = 3;

export type FindingKind = "retired-term" | "long-predict" | "boilerplate" | "answer-leak";

export interface Finding {
  kind: FindingKind;
  /** Where it is, as a content path: `<concept>.<field>` or `<itemKey>.<field>`. */
  where: string;
  detail: string;
}

const proseOf = (p: Paragraph): string => p.map((x: Part) => x.s).join("");

/** Prose only: inline code spans are code, not wording. */
const wordsOf = (p: Paragraph): string =>
  p
    .filter((x) => !x.code)
    .map((x) => x.s)
    .join("");

/**
 * The comments in a piece of code. They are read by the learner like prose, so
 * the terminology check covers them. `//` preceded by a colon or a quote is a
 * URL or part of a string, not a comment; this is a report, so the rare string
 * that still slips through is a false candidate, not a wrong verdict.
 */
export function commentsOf(code: string | null | undefined): string[] {
  if (!code) return [];
  const out: string[] = [];
  for (const m of code.matchAll(/\/\*([\s\S]*?)\*\//g)) out.push(m[1].trim());
  const withoutBlocks = code.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of withoutBlocks.matchAll(/(?:^|[^:'"`\\])\/\/([^\n]*)/gm))
    out.push(m[1].trim());
  return out.filter(Boolean);
}

/** Every learner-facing string in a concept, paired with where it lives. */
export function conceptText(c: Concept): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const add = (where: string, text: string | undefined) => {
    if (text) out.push({ where, text });
  };
  add(`${c.id}.title`, c.title);
  add(`${c.id}.short`, c.short);
  add(`${c.id}.lessonTitle`, c.lessonTitle);
  c.meta.objectives.forEach((o, i) => add(`${c.id}.objectives[${i}]`, o));
  add(`${c.id}.orientation.hook`, wordsOf(c.orientation.hook));
  add(`${c.id}.orientation.what`, wordsOf(c.orientation.what));
  c.orientation.terms.forEach(({ term, def }, i) =>
    add(`${c.id}.orientation.terms[${i}]`, `${term}: ${wordsOf(def)}`),
  );
  c.lessonBody.forEach((b, i) => {
    if (b.kind === "p" || b.kind === "model")
      add(`${c.id}.lesson[${i}]`, wordsOf(b.parts));
    if (b.kind === "callout") {
      add(`${c.id}.lesson[${i}].title`, b.title);
      b.paras.forEach((p, j) => add(`${c.id}.lesson[${i}].paras[${j}]`, wordsOf(p)));
    }
    if (b.kind === "table") {
      add(`${c.id}.lesson[${i}].caption`, wordsOf(b.caption));
      [b.head, ...b.rows]
        .flat()
        .forEach((p, j) => add(`${c.id}.lesson[${i}].cells[${j}]`, wordsOf(p)));
    }
    if (b.kind === "scene") {
      add(`${c.id}.lesson[${i}].title`, b.title);
      add(`${c.id}.lesson[${i}].label`, b.label);
      b.items.forEach((t) =>
        add(`${c.id}.lesson[${i}].${t.id}`, `${t.title ?? ""} ${t.caption ?? ""}`.trim()),
      );
      b.views.forEach((v, j) =>
        v.steps.forEach((s, k) => add(`${c.id}.lesson[${i}].views[${j}][${k}]`, s.note)),
      );
    }
    if (b.kind === "trace") {
      b.phases.forEach((t, j) => add(`${c.id}.lesson[${i}].phases[${j}]`, t));
      b.lanes.forEach((l) =>
        add(`${c.id}.lesson[${i}].${l.id}`, `${l.label} ${l.tag ?? ""}`),
      );
      b.steps.forEach((s, j) => add(`${c.id}.lesson[${i}].steps[${j}]`, s.note));
    }
    const code = b.kind === "callout" ? b.code : "code" in b ? b.code : null;
    if (code)
      commentsOf(code).forEach((t, j) => add(`${c.id}.lesson[${i}].comments[${j}]`, t));
  });
  commentsOf(c.example).forEach((t, j) => add(`${c.id}.example.comments[${j}]`, t));
  for (const it of [c.intro, ...c.variants]) out.push(...itemText(it));
  return out;
}

export function itemText(it: Item): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  out.push({ where: `${it.key}.title`, text: it.title });
  if (it.blindTitle) out.push({ where: `${it.key}.blindTitle`, text: it.blindTitle });
  it.paras.forEach((p, i) =>
    out.push({ where: `${it.key}.paras[${i}]`, text: wordsOf(p) }),
  );
  it.hints.forEach((h, i) =>
    h.paras.forEach((p, j) =>
      out.push({ where: `${it.key}.hints[${i}].paras[${j}]`, text: wordsOf(p) }),
    ),
  );
  if ("debrief" in it && it.debrief)
    it.debrief.paras.forEach((p, i) =>
      out.push({ where: `${it.key}.debrief[${i}]`, text: wordsOf(p) }),
    );
  if ("tests" in it)
    it.tests.forEach((t, i) =>
      out.push({ where: `${it.key}.tests[${i}]`, text: t.name }),
    );
  if (it.kind === "compare") {
    for (const side of ["a", "b"] as const)
      out.push({ where: `${it.key}.${side}.label`, text: it[side].label });
    it.options.forEach((o) =>
      out.push({ where: `${it.key}.options.${o.id}`, text: wordsOf(o.text) }),
    );
    it.explain.paras.forEach((p, i) =>
      out.push({ where: `${it.key}.explain[${i}]`, text: wordsOf(p) }),
    );
  }
  const code: [string, string | null | undefined][] = [
    ["stub", "stub" in it ? it.stub : undefined],
    ["solution", "solution" in it ? it.solution : undefined],
    ["code", "code" in it ? it.code : undefined],
    ["a", it.kind === "compare" ? it.a.code : undefined],
    ["b", it.kind === "compare" ? it.b.code : undefined],
    ["explain", it.kind === "compare" ? it.explain.code : undefined],
    ["debrief", "debrief" in it && it.debrief ? it.debrief.code : undefined],
  ];
  for (const [field, src] of code)
    commentsOf(src).forEach((t, i) =>
      out.push({ where: `${it.key}.${field}.comments[${i}]`, text: t }),
    );
  return out;
}

export function trackText(t: TrackMeta): { where: string; text: string }[] {
  return [
    { where: `${t.id}.blurb`, text: t.blurb },
    { where: `${t.id}.overview`, text: t.overview },
    { where: `${t.id}.audience`, text: t.audience },
    ...t.outcomes.map((o) => ({ where: `${t.id}.outcomes.${o.id}`, text: o.text })),
    ...t.assumes.map((a, i) => ({ where: `${t.id}.assumes[${i}]`, text: a })),
    ...t.sections.flatMap((s, i) => [
      { where: `${t.id}.sections[${i}].title`, text: s.title },
      { where: `${t.id}.sections[${i}].goal`, text: s.goal },
    ]),
  ];
}

export function retiredTerms(texts: { where: string; text: string }[]): Finding[] {
  const out: Finding[] = [];
  for (const { where, text } of texts)
    for (const r of RETIRED_TERMS)
      if (r.pattern.test(text))
        out.push({ kind: "retired-term", where, detail: `"${r.term}" → ${r.instead}` });
  return out;
}

export function longPredicts(items: Item[]): Finding[] {
  return items
    .filter((it) => it.kind === "predict" && it.expected.length > PREDICT_LINE_LIMIT)
    .map((it) => ({
      kind: "long-predict" as const,
      where: it.key,
      detail: `${it.kind === "predict" ? it.expected.length : 0} expected lines (limit ${PREDICT_LINE_LIMIT})`,
    }));
}

export function boilerplate(items: Item[]): Finding[] {
  const seen = new Map<string, string[]>();
  for (const it of items)
    for (const p of it.paras) {
      const text = proseOf(p).trim();
      if (text.length < 40) continue;
      seen.set(text, [...(seen.get(text) ?? []), it.key]);
    }
  return [...seen]
    .filter(([, keys]) => keys.length >= BOILERPLATE_MIN)
    .map(([text, keys]) => ({
      kind: "boilerplate" as const,
      where: `${keys.length} items`,
      detail: `"${text.length > 90 ? text.slice(0, 87) + "…" : text}"`,
    }));
}

/**
 * An independent item whose brief quotes code that only the solution contains
 * has handed over part of the answer. A lesson's intro item is guided practice
 * and may name the approach, so it is exempt. A checkpoint's intro is not: a
 * checkpoint is a cumulative assessment from its first item, so every item in
 * it is checked, along with every review variant.
 */
export function answerLeaks(concept: Concept): Finding[] {
  const out: Finding[] = [];
  const checkpoint = concept.checkpoint === true || concept.sectionCheckpoint === true;
  const independent = checkpoint
    ? [concept.intro, ...concept.variants]
    : concept.variants;
  for (const it of independent) {
    if (!("stub" in it)) continue;
    const norm = (s: string) => s.replace(/\s+/g, " ");
    const stub = norm(it.stub);
    const solution = norm(it.solution);
    const spans = it.paras.flatMap((p) => p.filter((x) => x.code).map((x) => norm(x.s)));
    const leaked = [...new Set(spans)].filter(
      (s) => s.length >= 4 && solution.includes(s) && !stub.includes(s),
    );
    if (leaked.length)
      out.push({
        kind: "answer-leak",
        where: `${it.key}.paras`,
        detail: `brief quotes solution-only code: ${leaked.map((s) => `\`${s}\``).join(", ")}`,
      });
  }
  return out;
}

export function audit(concepts: Concept[], tracks: TrackMeta[]): Finding[] {
  const items = concepts.flatMap((c) => [c.intro, ...c.variants]);
  return [
    ...retiredTerms([...tracks.flatMap(trackText), ...concepts.flatMap(conceptText)]),
    ...longPredicts(items),
    ...boilerplate(items),
    ...concepts.flatMap(answerLeaks),
  ];
}

const HEADINGS: Record<FindingKind, string> = {
  "answer-leak": "Answer leakage in independent items",
  "long-predict": "Predicts that ask for transcription",
  boilerplate: "Boilerplate repeated across items",
  "retired-term": "Retired house terms in learner-facing text",
};

export function renderReport(findings: Finding[]): string {
  const lines = [
    "# Content audit",
    "",
    "Candidates for review under `docs/EDITORIAL-STANDARD.md`, not verdicts.",
    "",
    ...Object.entries(HEADINGS).map(
      ([k, h]) => `- ${h}: ${findings.filter((f) => f.kind === k).length}`,
    ),
  ];
  for (const [kind, heading] of Object.entries(HEADINGS)) {
    const list = findings.filter((f) => f.kind === kind);
    if (!list.length) continue;
    lines.push("", `## ${heading}`, "");
    for (const f of list) lines.push(`- \`${f.where}\` — ${f.detail}`);
  }
  return lines.join("\n") + "\n";
}
