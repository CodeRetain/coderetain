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
    blurb: 'How closures, this, array methods, promises, type coercion and hoisting work in JavaScript, and how to fix the bugs they cause.',
    overview: 'This track has one lesson on each of six topics: closures, this, array methods, promises, type coercion and hoisting. Each lesson explains the rule JavaScript follows, then gives you exercises to practice it. The last lesson is a checkpoint: problems that mix these topics without telling you which one applies.',
    audience: 'You already write JavaScript, but the same few behaviors still cause bugs you find hard to explain.',
    outcomes: [
      { id: 'js.closure-scope', text: 'Explain which variables a closure can use, and which functions share them' },
      { id: 'js.async-order', text: 'Predict the order in which async code runs' },
      { id: 'js.array-verbs', text: 'Choose between map, forEach and reduce' },
      { id: 'js.this-callsite', text: 'Work out what this refers to in a regular function call and in an arrow function' },
    ],
    assumes: ['Variables, functions, objects and arrays', 'No framework knowledge needed'],
    startHereId: 'closures',
    sections: [
      { title: 'State and functions', goal: 'Predict which variables a function can use, and what this refers to when it is called.', conceptIds: ['closures', 'this'] },
      { title: 'Data and time', goal: 'Choose the right array method, and predict the order async code runs in.', conceptIds: ['arrays', 'promises'] },
      { title: 'The rules under the syntax', goal: 'Predict how values are converted, and when a variable can be used.', conceptIds: ['coercion', 'tdz'] },
      { title: 'Checkpoint', goal: 'Solve problems that mix topics from the whole track, without being told which one applies.', conceptIds: ['js-checkpoint'] },
    ],
  },
  {
    id: 'react', label: 'React',
    blurb: 'How state updates, effects, refs and memoization work in React, and how to fix the bugs they cause.',
    overview: 'Each time React renders a component, that render gets its own props and state. Setting state does not change them: React queues the update, and a later render applies it. The event handlers and effects created during a render keep reading that render\'s values, even after a newer render, which is why state can look out of date. React also compares dependencies between renders to decide whether to run an effect again or reuse a memoized value. This track covers these rules, along with when to use a ref and how to clean up an effect. Each section ends with a checkpoint, and the last one covers the whole track: problems that mix topics without telling you which one applies.',
    audience: 'You already build React components, but stale state, dependency arrays or effects still cause bugs you find hard to explain.',
    outcomes: [
      { id: 'react.stale-diagnosis', text: 'Find and fix effects and callbacks that read out-of-date state (stale closures)' },
      { id: 'react.deps-deliberate', text: 'Write a correct dependency array and explain each entry' },
      { id: 'react.storage-choice', text: 'Choose between a local variable, state and a ref' },
      { id: 'react.memo-real', text: 'Tell when memoization skips work, and fix it when it does not' },
    ],
    assumes: ['Components and JSX basics', 'Helpful: the closures lesson in the JavaScript track'],
    startHereId: 'r-batch',
    sections: [
      { title: 'State fundamentals', goal: 'Predict when a state update takes effect, and choose between a local variable, state and a ref.', conceptIds: ['r-batch', 'r-ref', 'r-state-check'] },
      { title: 'Effects and closures', goal: 'Work out which render\'s values an effect reads, and when it runs again.', conceptIds: ['r-stale', 'r-deps', 'r-effect-check'] },
      { title: 'Lifecycle and identity', goal: 'Clean up what an effect starts, and keep memoized values stable between renders.', conceptIds: ['r-cleanup', 'r-memo', 'r-identity-check'] },
      { title: 'Checkpoint', goal: 'Solve problems that mix topics from the whole track, without being told which one applies.', conceptIds: ['react-checkpoint'] },
    ],
  },
  {
    id: 'vue', label: 'Vue',
    blurb: 'How refs, computed values and watchers track changes in Vue, and how to fix updates that never arrive.',
    overview: 'Vue records which reactive data a component\'s render, a computed value or a watcher reads, and responds when that data changes. If you copy a primitive value, such as a number or a string, out of a ref or a reactive object, the copy does not update when the original changes. This track covers refs, destructuring, computed values, watchers, and deep and shallow tracking. It also covers why the DOM updates slightly later than your data. The last lesson is a checkpoint: problems that mix these topics without telling you which one applies.',
    audience: 'You already use the Composition API, but sometimes a value changes and the page or a watcher does not respond.',
    outcomes: [
      { id: 'vue.reactivity-loss', text: 'Spot code that copies a value and loses reactivity' },
      { id: 'vue.derived-timing', text: 'Predict when computed values and watchers run' },
      { id: 'vue.depth-choice', text: 'Choose between deep and shallow tracking' },
      { id: 'vue.dom-read-timing', text: 'Read the DOM after Vue has updated it' },
    ],
    assumes: ['Single-file component basics', 'Helpful: the closures lesson in the JavaScript track'],
    startHereId: 'v-ref',
    sections: [
      { title: 'Refs and destructuring', goal: 'Keep a value reactive when you pass it around or destructure it.', conceptIds: ['v-ref', 'v-destructure'] },
      { title: 'Derived state and watchers', goal: 'Predict which reads and writes make a computed value or a watcher run.', conceptIds: ['v-computed', 'v-watch'] },
      { title: 'Depth and timing', goal: 'Know which nested changes Vue tracks, and when the DOM updates.', conceptIds: ['v-deep', 'v-flush'] },
      { title: 'Checkpoint', goal: 'Solve problems that mix topics from the whole track, without being told which one applies.', conceptIds: ['vue-checkpoint'] },
    ],
  },
  {
    id: 'ts', label: 'TypeScript',
    blurb: 'How to narrow types, model data with unions and check data from outside your program, so that your types match what arrives at runtime.',
    overview: 'TypeScript checks your code before it runs, and the types are then removed. It cannot check data that arrives while the program is running, such as an API response. This track covers type guards, discriminated unions, making the compiler report a case you forgot to handle, how TypeScript decides that two types are compatible, and the unknown type. The last lesson is a checkpoint: problems that mix these topics without telling you which one applies.',
    audience: 'You already write TypeScript, but data that does not match its declared type still causes errors at runtime.',
    outcomes: [
      { id: 'ts.guards-trusted', text: 'Write type guards that narrow correctly' },
      { id: 'ts.discriminated-unions', text: 'Model variants as discriminated unions' },
      { id: 'ts.exhaustive-errors', text: 'Make a missing case a compile error' },
      { id: 'ts.boundary-quarantine', text: 'Validate untyped data before the rest of the program uses it' },
    ],
    assumes: ['Comfortable JavaScript', 'Helpful: the type coercion lesson in the JavaScript track'],
    startHereId: 't-narrow',
    sections: [
      { title: 'Guards and unions', goal: 'Write runtime checks that narrow a type, and handle every case of a union.', conceptIds: ['t-narrow', 't-union', 't-exhaust'] },
      { title: 'Structural types and unknown data', goal: 'Know when two types are compatible, and check data whose type you cannot rely on.', conceptIds: ['t-structural', 't-unknown'] },
      { title: 'Checkpoint', goal: 'Solve problems that mix topics from the whole track, without being told which one applies.', conceptIds: ['ts-checkpoint'] },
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
