// Aggregated curriculum. Per-track content lives in ./tracks/*; this file
// concatenates and stays the single import point for the store and tests.
// Calibration contract (enforced by src/sandbox/selftest.test.ts): every stub
// fails its suite, every solution passes, every predict matches real output.
import type { Concept, TrackId } from '../types';
import { JS_CONCEPTS } from './tracks/js';
import { REACT_CONCEPTS } from './tracks/react';
import { VUE_CONCEPTS } from './tracks/vue';
import { TS_CONCEPTS } from './tracks/ts';

export interface TrackMeta {
  id: TrackId;
  label: string;
  blurb: string;
}

export const TRACKS: TrackMeta[] = [
  { id: 'js', label: 'JavaScript', blurb: 'The deep track: the mechanics under every framework.' },
  { id: 'react', label: 'React', blurb: 'Starter set: hooks, renders, and the closure problem in a new outfit.' },
  { id: 'vue', label: 'Vue', blurb: 'Starter set: refs, reactivity, and where it silently disconnects.' },
  { id: 'ts', label: 'TypeScript', blurb: 'Starter set: what the types actually do at runtime.' },
];

export const CONCEPTS: Concept[] = [
  ...JS_CONCEPTS,
  ...REACT_CONCEPTS,
  ...VUE_CONCEPTS,
  ...TS_CONCEPTS,
];
