// Aggregated curriculum. Per-track content lives in ./tracks/*; this file
// concatenates and stays the single import point for the store and tests.
// Calibration contract (enforced by src/sandbox/selftest.test.ts): every stub
// fails its suite, every solution passes, every predict matches real output.
import type { Concept, Item, TrackId } from '../types';
import { JS_CONCEPTS } from './tracks/js';
import { REACT_CONCEPTS } from './tracks/react';
import { VUE_CONCEPTS } from './tracks/vue';
import { TS_CONCEPTS } from './tracks/ts';

/** Global curriculum revision. Bumped when the shipped content changes in a
 * way worth naming — v1 was the launch set; v2 adds concept metadata and the
 * 2026 lesson-accuracy pass. Item-level rewrites bump the item's own
 * `version`, not this. */
export const CONTENT_VERSION = 2;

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

export interface TrackMeta {
  id: TrackId;
  label: string;
  blurb: string;
}

export const TRACKS: TrackMeta[] = [
  { id: 'js', label: 'JavaScript', blurb: 'Six mechanics treated in depth — closures, arrays, promises, this, coercion, hoisting — then a checkpoint that mixes them.' },
  { id: 'react', label: 'React', blurb: 'Starter set: hooks, renders, and the closure problem in a new outfit, plus a checkpoint across all of it.' },
  { id: 'vue', label: 'Vue', blurb: 'Starter set: refs, reactivity, and where it silently disconnects — with a checkpoint on the whole chain.' },
  { id: 'ts', label: 'TypeScript', blurb: 'Starter set: what the types actually do at runtime, and a checkpoint where real data arrives.' },
];

export const CONCEPTS: Concept[] = [
  ...JS_CONCEPTS,
  ...REACT_CONCEPTS,
  ...VUE_CONCEPTS,
  ...TS_CONCEPTS,
];
