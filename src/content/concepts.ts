// Aggregated curriculum. Per-track content lives in ./tracks/*; this file
// concatenates and stays the single import point for the store and tests.
// Calibration contract (enforced by src/sandbox/selftest.test.ts): every stub
// fails its suite, every solution passes, every predict matches real output.
import type {
  Concept,
  Item,
  ItemKind,
  TrackId,
  TrackObjective,
  TrackSection,
} from '../types';
import type { StabilityTier } from '../engine/tiers';
import { JS_CONCEPTS } from './tracks/js';
import { REACT_CONCEPTS } from './tracks/react';
import { VUE_CONCEPTS } from './tracks/vue';
import { TS_CONCEPTS } from './tracks/ts';
import type { Topic } from './topics';
import { resolveTopic } from './topics';

/** Global curriculum revision. Bumped when the shipped content changes in a
 * way worth naming — v1 was the launch set; v2 adds concept metadata and the
 * 2026 lesson-accuracy pass; v3 adds orientation and the course layer
 * (tracks/sections/topic index). Item-level rewrites bump the item's own
 * `version`, not this. */
export const CONTENT_VERSION = 3;

/** An item's content revision; absent means 1 (the launch revision). */
export const itemVersion = (it: Item): number => it.version ?? 1;

/** The persistence key a draft for `key` at revision `version` lives under.
 * Version 1 is the bare item key, which is exactly what every pre-versioning
 * snapshot stored — old drafts keep working without a schema migration. */
export const draftKeyAt = (key: string, version: number): string =>
  version <= 1 ? key : `${key}@v${version}`;

/** Where the CURRENT revision's draft lives. When an item's version bumps,
 * this key moves — the old draft stops loading into the rewritten challenge
 * but stays in storage under its old key as recoverable text. */
export const draftKey = (it: Item): string => draftKeyAt(it.key, itemVersion(it));

/** A track is a course, not a folder: `sections` is its syllabus and its
 * display order, and the prose fields are what a learner needs before
 * committing to it. `blurb` stays card-level copy; `overview`, `audience`,
 * `outcomes` and `assumes` are the track page. Backticks do not parse in
 * these fields — they render as plain text, so write the words out. */
export interface TrackMeta {
  id: TrackId;
  label: string;
  blurb: string;
  /** The page-level account of the course: what it actually teaches and how
   * the lessons build on each other. Renders as the lead paragraph on the
   * track page, between `blurb` and `audience`. */
  overview: string;
  /** Who this track is for, one sentence. */
  audience: string;
  /** After this track you can … Each carries a stable id that checkpoint
   * items reference through `assesses`, so a promise nothing measures is
   * visible in the data rather than only in the prose. */
  outcomes: TrackObjective[];
  /** Entry requirements in plain words; may name another track. */
  assumes: string[];
  /** Ordered syllabus. Every concept of the track appears exactly once. */
  sections: TrackSection[];
  /** First concept of the first section. Must have no hard prerequisites. */
  startHereId: string;
}

export const TRACKS: TrackMeta[] = [
  {
    id: 'js', label: 'JavaScript',
    blurb: 'Six mechanics treated in depth — closures, arrays, promises, this, coercion, hoisting — then a checkpoint that mixes them.',
    overview: 'Six mechanics, one lesson each, in the order they build on each other. Every lesson starts from a case where the obvious reading is wrong, states the rule the engine actually follows, then gives you a challenge graded by tests in your browser. The checkpoint mixes all six, because real code rarely presents them one at a time.',
    audience: 'You write JavaScript regularly but keep re-debugging the same six mechanics.',
    outcomes: [
      { id: 'js.closure-scope', text: 'Read any closure and say what it can see' },
      { id: 'js.async-order', text: 'Predict the order a block of async logs prints in' },
      { id: 'js.array-verbs', text: 'Pick the right array verb without checking MDN' },
      { id: 'js.this-callsite', text: 'Explain what this refers to from the call-site alone' },
    ],
    assumes: ['Variables, functions, objects and arrays', 'No framework knowledge'],
    startHereId: 'closures',
    sections: [
      { title: 'State and functions', goal: 'Know what a function can see, and what it keeps.', conceptIds: ['closures', 'this'] },
      { title: 'Data and time', goal: 'Know what comes back, and when.', conceptIds: ['arrays', 'promises'] },
      { title: 'The rules under the syntax', goal: 'Know what the engine did before your first line ran.', conceptIds: ['coercion', 'tdz'] },
      { title: 'Checkpoint', goal: 'Prove the mechanics hold when they arrive together.', conceptIds: ['js-checkpoint'] },
    ],
  },
  {
    id: 'react', label: 'React',
    blurb: 'Starter set: hooks, renders, and the closure problem in a new outfit, plus a checkpoint across all of it.',
    overview: 'A starter set built on one idea: each render is a snapshot, and the effects and callbacks it creates keep looking at that snapshot. Batching, refs, stale closures, dependency arrays, cleanup and memoization all follow from it. The checkpoint mixes them the way a real component does.',
    audience: 'You ship React but effects, deps, and stale state still bite.',
    outcomes: [
      { id: 'react.stale-diagnosis', text: 'Diagnose any stale-closure bug' },
      { id: 'react.deps-deliberate', text: 'Write dependency arrays deliberately' },
      { id: 'react.storage-choice', text: 'Choose local, state or ref on purpose' },
      { id: 'react.memo-real', text: 'Make memoization actually memoize' },
    ],
    assumes: ['Components and JSX basics', 'Closures from the JavaScript track pay off here'],
    startHereId: 'r-batch',
    sections: [
      { title: 'State fundamentals', goal: 'Know when a set call becomes a value, and which box to keep it in.', conceptIds: ['r-batch', 'r-ref', 'r-state-check'] },
      { title: 'Effects and closures', goal: 'Know which render your effect is living in.', conceptIds: ['r-stale', 'r-deps', 'r-effect-check'] },
      { title: 'Lifecycle and identity', goal: 'Pair setups with cleanups, and stop fake-memoizing.', conceptIds: ['r-cleanup', 'r-memo', 'r-identity-check'] },
      { title: 'Checkpoint', goal: 'Mixed retrieval across the track.', conceptIds: ['react-checkpoint'] },
    ],
  },
  {
    id: 'vue', label: 'Vue',
    blurb: 'Starter set: refs, reactivity, and where it silently disconnects — with a checkpoint on the whole chain.',
    overview: 'A starter set on the one thing that quietly breaks reactivity: taking the value out of the box. Refs, destructuring, computeds, watchers, deep versus shallow tracking and flush timing are the same question asked in different places — what is still connected, and when does it run. The checkpoint follows one change through the whole chain.',
    audience: 'You use the Composition API but reactivity still disconnects silently on you.',
    outcomes: [
      { id: 'vue.reactivity-loss', text: 'Never lose reactivity to a copy-out again' },
      { id: 'vue.derived-timing', text: 'Know when computeds and watchers actually run' },
      { id: 'vue.depth-choice', text: 'Pick deep or shallow tracking deliberately' },
      { id: 'vue.dom-read-timing', text: 'Read the DOM at the right moment' },
    ],
    assumes: ['Single-file component basics', 'Closures from the JavaScript track help'],
    startHereId: 'v-ref',
    sections: [
      { title: 'The box and the wire', goal: 'Hold the ref, not a photocopy.', conceptIds: ['v-ref', 'v-destructure'] },
      { title: 'Derived state and watchers', goal: 'Know what runs, on which read or write.', conceptIds: ['v-computed', 'v-watch'] },
      { title: 'Depth and timing', goal: 'Know how far tracking reaches, and when reactions land.', conceptIds: ['v-deep', 'v-flush'] },
      { title: 'Checkpoint', goal: 'Mixed retrieval across the track.', conceptIds: ['vue-checkpoint'] },
    ],
  },
  {
    id: 'ts', label: 'TypeScript',
    blurb: 'Starter set: what the types actually do at runtime, and a checkpoint where real data arrives.',
    overview: 'A starter set about the line between the checker and the runtime. Guards, discriminated unions, exhaustiveness, structural typing and unknown all answer one question — what does the checker actually know here, and what did you tell it without evidence. The checkpoint hands you untyped data at a boundary and makes you type it honestly.',
    audience: 'You write TypeScript but runtime data keeps embarrassing your types.',
    outcomes: [
      { id: 'ts.guards-trusted', text: 'Write guards the checker trusts' },
      { id: 'ts.discriminated-unions', text: 'Model variants as discriminated unions' },
      { id: 'ts.exhaustive-errors', text: 'Make a missing case a compile error' },
      { id: 'ts.boundary-quarantine', text: 'Quarantine untyped data at the boundary' },
    ],
    assumes: ['Comfortable JavaScript', 'Coercion from the JavaScript track sharpens the typeof material'],
    startHereId: 't-narrow',
    sections: [
      { title: 'Guards and unions', goal: 'Make runtime checks the checker can believe.', conceptIds: ['t-narrow', 't-union', 't-exhaust'] },
      { title: 'The shape of trust', goal: 'Know what the type system matches, and where its guarantees end.', conceptIds: ['t-structural', 't-unknown'] },
      { title: 'Checkpoint', goal: 'Mixed retrieval across the track.', conceptIds: ['ts-checkpoint'] },
    ],
  },
];

export const CONCEPTS: Concept[] = [
  ...JS_CONCEPTS,
  ...REACT_CONCEPTS,
  ...VUE_CONCEPTS,
  ...TS_CONCEPTS,
];

const BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));

// Built once at load. The sections are the source of display order, so every
// surface that lists a track — page, card numbering, skill map — reads the
// same array and they cannot drift apart.
const SYLLABUS = new Map<TrackId, Concept[]>(
  TRACKS.map((t) => [
    t.id,
    t.sections.flatMap((s) => s.conceptIds.flatMap((id) => BY_ID.get(id) ?? [])),
  ]),
);

export const conceptById = (id: string): Concept | undefined => BY_ID.get(id);

/** A track's concepts in syllabus (display) order — which is not `num` order.
 * `num` is a stable internal sort key and is no longer shown to anyone. */
export const trackConcepts = (trackId: TrackId): Concept[] => SYLLABUS.get(trackId) ?? [];

/** 1-based position and count within the concept's own track, syllabus order.
 * `{ i: 0 }` would mean the concept is missing from its track's sections,
 * which the structure test in meta.test.ts rules out. */
export const lessonPos = (c: Concept): { i: number; n: number } => {
  const list = trackConcepts(c.track);
  return { i: list.findIndex((x) => x.id === c.id) + 1, n: list.length };
};

/** The line above a running challenge at full cue level: where this lesson sits
 * in its own track, then its title. It lives here rather than in the component
 * because it is a decision about how much a learner is told before they answer.
 * `challengeCue` below is what components actually call. */
export const challengeHeading = (c: Concept): string =>
  `${String(lessonPos(c).i).padStart(2, '0')} · ${c.title}`;

/** What a blind item is called when nothing better is authored. Says what to
 * do and nothing about which mechanism does it. */
const GENERIC_TITLE: Record<ItemKind, string> = {
  predict: 'What does this log?',
  fix: 'Fix the bug',
  debug: 'Fix the bug',
  write: 'Implement the behavior',
  cloze: 'Implement the behavior',
  compare: 'Which is better?',
};

/**
 * How much a challenge tells you about itself before you answer.
 *
 * The whole argument for this product is retrieval, and a heading that names
 * the mechanism has already done the retrieval for you: "Dependency arrays &
 * Object.is / Fix the object dependency" leaves nothing to work out but the
 * syntax. That is the right amount of help while a concept is being learned and
 * the wrong amount once it is held, so the cue level follows the tier
 * (engine/tiers) rather than being the same for every review forever.
 *
 * - learning: everything. Track position, concept title, the authored item title.
 * - holding: the concept title goes. The track stays, so the learner still knows
 *   where they are, and the bar's own "queue: N due" says how much is left;
 *   the item title stays descriptive.
 * - durable: the concept is not named at all until after the attempt, and the
 *   item is called by its `blindTitle` or by a generic phrasing of its kind.
 *
 * `reveal` is what to print once the attempt is graded — the debrief is where a
 * blind item finally says what it was about. It is null at every other tier,
 * because there was nothing hidden to reveal.
 *
 * One function, so no component decides any of this. A view that wants a
 * heading asks here; a view that wants to be cleverer than this has to change
 * this. Nothing code can do reaches an item's own prose — a brief that names
 * the mechanism defeats the policy, and that stays an authoring rule.
 */
export interface ChallengeCue {
  heading: string;
  title: string;
  reveal: string | null;
}

export function challengeCue(c: Concept, it: Item, tier: StabilityTier): ChallengeCue {
  if (tier === 'learning') {
    return { heading: challengeHeading(c), title: it.title, reveal: null };
  }
  if (tier === 'holding') {
    const track = TRACKS.find((t) => t.id === c.track);
    return {
      heading: `${track ? track.label : c.track} review`,
      title: it.title,
      reveal: null,
    };
  }
  return {
    heading: '',
    title: it.blindTitle ?? GENERIC_TITLE[it.kind],
    reveal: `This tested ${c.title}.`,
  };
}

/** The whole curriculum in course order: each track's syllabus in turn, tracks
 * in TRACKS order. This is what the scheduler ranks by. `CONCEPTS` is authoring
 * order — plain concatenation of the track files — and the two stopped agreeing
 * the moment sections could teach a track in a different order than it was
 * written in, which is how "start here" could recommend the wrong lesson next. */
export const SYLLABUS_ORDER: Concept[] = TRACKS.flatMap((t) => trackConcepts(t.id));

const SYLLABUS_POS = new Map(SYLLABUS_ORDER.map((c, i) => [c.id, i]));

/** A concept's position in SYLLABUS_ORDER. -1 cannot happen for a shipped
 * concept: meta.test.ts asserts every track's sections cover it exactly once. */
export const syllabusIndex = (id: string): number => SYLLABUS_POS.get(id) ?? -1;

/** Either kind of checkpoint. The two differ in what they gate on and how much
 * they claim to measure; everything that only cares "is this a mixed-retrieval
 * concept rather than a lesson" asks this. */
export const isCheckpoint = (c: Concept): boolean =>
  c.checkpoint === true || c.sectionCheckpoint === true;

const OBJECTIVES = new Map(TRACKS.flatMap((t) => t.outcomes.map((o) => [o.id, t.id])));

/** Which track an objective id belongs to, or undefined if nothing owns it. */
export const objectiveTrack = (id: string): TrackId | undefined => OBJECTIVES.get(id);

// Every tag plus every orientation term, canonicalized through the topic
// registry (./topics) so a tag's plural and a term's singular — or any other
// spelling variant an author reaches for, like 'event-loop' vs 'event loop' —
// land on one row instead of two. A string the registry doesn't recognize is
// dropped here rather than thrown on; the structure test in meta.test.ts is
// what makes an unregistered tag or term a build-breaking bug instead of a
// silently minted near-duplicate.
const TOPIC_INDEX: { id: string; label: string; conceptIds: string[] }[] = (() => {
  const byId = new Map<string, { label: string; conceptIds: string[] }>();
  for (const c of CONCEPTS) {
    const raw = [...c.meta.tags, ...c.orientation.terms.map((t) => t.term)];
    const topics = new Set(
      raw.map(resolveTopic).filter((t): t is Topic => t !== undefined),
    );
    for (const topic of topics) {
      const entry = byId.get(topic.id);
      if (entry) entry.conceptIds.push(c.id);
      else byId.set(topic.id, { label: topic.label, conceptIds: [c.id] });
    }
  }
  return [...byId]
    .map(([id, { label, conceptIds }]) => ({ id, label, conceptIds }))
    .sort((a, b) => a.label.localeCompare(b.label));
})();

/** The alphabetized topic index behind `/topics`. */
export const topicIndex = (): { id: string; label: string; conceptIds: string[] }[] =>
  TOPIC_INDEX;
