// Aggregated curriculum. Per-track content lives in ./tracks/*; this file
// concatenates and stays the single import point for the store and tests.
// Calibration contract (enforced by src/sandbox/selftest.test.ts): every stub
// fails its suite, every solution passes, every predict matches real output.
import type { Concept, Item, TrackId, TrackObjective, TrackSection } from '../types';
import { JS_CONCEPTS } from './tracks/js';
import { REACT_CONCEPTS } from './tracks/react';
import { VUE_CONCEPTS } from './tracks/vue';
import { TS_CONCEPTS } from './tracks/ts';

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
 * display order, and the three prose fields are what a learner needs before
 * committing to it. `blurb` stays card-level copy; `audience`, `outcomes` and
 * `assumes` are the track page. Backticks do not parse in these fields — they
 * render as plain text, so write the words out. */
export interface TrackMeta {
  id: TrackId;
  label: string;
  blurb: string;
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

/** The line above a running challenge: where this lesson sits in its own
 * track, then its title. It lives here rather than in the component because it
 * is a decision about how much a learner is told before they answer, and cue
 * removal will make that decision depend on how well they know the concept.
 * One home for the policy, one place to change it. */
export const challengeHeading = (c: Concept): string =>
  `${String(lessonPos(c).i).padStart(2, '0')} · ${c.title}`;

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

// Every tag plus every orientation term, each carrying the concepts that use
// it. Terms are lowercased so a sentence-cased definition and a mid-sentence
// mention are one topic; tags are left as authored, because 'useEffect' is a
// name and 'useeffect' is not.
const TOPIC_INDEX: { topic: string; conceptIds: string[] }[] = (() => {
  const byTopic = new Map<string, string[]>();
  for (const c of CONCEPTS) {
    const topics = [
      ...c.meta.tags,
      ...c.orientation.terms.map((t) => t.term.toLowerCase()),
    ].map((t) => t.trim());
    for (const topic of new Set(topics)) {
      const list = byTopic.get(topic);
      if (list) list.push(c.id);
      else byTopic.set(topic, [c.id]);
    }
  }
  return [...byTopic]
    .map(([topic, conceptIds]) => ({ topic, conceptIds }))
    .sort((a, b) => a.topic.localeCompare(b.topic));
})();

/** The alphabetized topic index behind `/topics`. */
export const topicIndex = (): { topic: string; conceptIds: string[] }[] => TOPIC_INDEX;
