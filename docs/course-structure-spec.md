# Course Structure Spec — orientation, tracks, syllabus, topic index

_Work order for the executing model (Opus). Written 2026-08-02 after a full audit
of all 23 shipped lessons and the planned-track specs. Execute exactly; every
open decision is already decided below. Companion file for future tracks:
`coderetain-harness-and-course-schemas.md`, which lives one level ABOVE the
repo root at `/Users/randallwhitlock/coderetain-app/` — referenced below as
"the companion file"._

> **Historical note (2026-08-12).** This work order is executed. Its counts
> (23–27 concepts, 131 items) are frozen at the time of writing — current
> numbers are generated into `docs/counts.generated.md`. Its checkpoint
> contract (2–4 hard prerequisites) and §8 future-track slates are
> superseded: final checkpoints now gate on every non-checkpoint concept
> with 6–8 cumulative items, and slates live in `docs/curriculum-roadmap.md`.
> The structural schemas and test contracts it defines remain accurate.

---

## 0. Reconciliation with `feat/item-mix` (read this first)

A parallel stream is mid-flight: the item-mix rebalance (worktree
`coderetain-app/coderetain-item-mix`, branch `feat/item-mix`, infra committed,
content pending). Its handoff file is deleted before its merge, so the durable
facts this spec depends on are absorbed here:

- It adds a `compare` item kind + `Debrief`/debrief panels, converts 4–5
  predicts per track, adds new `write` items, and adds **one checkpoint
  concept per track** (`js-checkpoint` num '24', `react-checkpoint` '25',
  `vue-checkpoint` '26', `ts-checkpoint` '27', `checkpoint: true`, 2–4
  in-track `meta.prerequisites`, appended last in each track array).
- It extends `src/content/meta.test.ts` with per-track mix band tests
  (25/25/25/15/10 with tolerances) and "exactly one checkpoint per track,
  ≥2 prereqs". Those tests are deliberately red on that branch until its
  content lands. This spec's structure-contract tests (§9) are ADDITIONS to
  the same file — never weaken or delete the band tests.
- **Sequencing: `feat/item-mix` merges to `main` first; every branch in §10
  starts after that merge, from up-to-date `main`.** Rationale: both streams
  edit `types.ts`, `parse.ts`, `concepts.ts`, `meta.test.ts`, and all four
  `tracks/*.ts`; item-mix also bumps item `version`s on converted items (its
  contract, not ours — §1's "no version bumps" applies to orientation work
  only). If item-mix stalls, ask Randall before reordering — landing this
  first forces the checkpoint author to backfill orientation and syllabus
  entries on a moving branch.
- **Workspace caution (durable):** the primary checkout
  (`coderetain-app/coderetain`) has sat on `feat/framework-runtimes` with
  uncommitted interleaved edits. Branch from clean, up-to-date `main` in a
  fresh worktree if the primary checkout is still dirty; never author on top
  of that state. If `feat/framework-runtimes` lands around the same time,
  expect small conflicts in `types.ts` (it and this spec both extend it).
- **Concept arithmetic — the handoff has a miscount.** 23 existing + 4
  checkpoints = **27 concepts** (its own nums run '01'–'27'); its "26
  concepts" README instruction is wrong. Its item table (33+33+31+34 =
  **131 graded items**) is right. `npm run generate:counts` derives the real
  numbers; whoever writes README/SANDBOX prose writes 27, not 26.
- The handoff's "consider updating the four TRACKS blurbs" is superseded:
  this spec's PR 1 rewrites `TrackMeta` wholesale (§7) — refresh all four
  blurbs there (js "Six mechanics…" must account for the checkpoint).
- `CONTENT_VERSION`: item-mix bumps item-level `version`s only, per the
  comment in `concepts.ts`; the bump to 3 (§3) belongs to this spec and
  stands regardless of merge order.

## 1. The problem (with receipts)

Every one of the 23 lessons opens mid-stream. The first thing a learner reads
is the compressed mental model, then mechanism prose that assumes they already
know what the concept is, why it matters, and what the jargon means:

- `js/closures` opens: _"A captured variable is a live wire back to its
  binding."_ — assumes you know what "captured," "binding," and closures are.
- `vue/v-ref` opens: _"`ref(v)` returns an object with one tracked property."_
  — assumes you know what a ref is for and what "tracked" means.
- `ts/t-narrow` opens: _"Narrowing is the checker believing your runtime
  checks."_ — "narrowing," "checker," and unions are never introduced.
- `react/r-stale` says mid-lesson _"it is the closures lesson"_ — but nothing
  tells a learner to do the JS closures lesson first; `meta.prerequisites` is
  `[]` because gating is per-track.

Course-level, there is no course:

- A track page is a one-line blurb plus a flat card list (`TrackView.tsx` renders
  `t.blurb`; `ConceptCard` renders `num`, `title`, `short`). No sections, no
  outline, no "start here," no stated outcomes or entry assumptions.
- `meta.objectives` exists on every concept and **is rendered nowhere** (grep:
  only `SkillMapDrawer` touches `meta.*`, and only `prerequisites`).
- Numbering is global `01`–`23`, so the TypeScript track starts at "19" —
  reads like being dropped into the middle of someone else's book.
- There is no index of topics anywhere.

What is NOT broken: the model → mechanism (predict/run) → pitfall → deepdive →
decision-rule body is good and stays. This spec adds the missing front of each
lesson and the missing course layer around them. **No stub, solution, test, or
`expected` array is touched anywhere in this work** — calibration is untouched,
no item `version` bumps, selftest must pass unmodified.

## 2. Scope

- IN: schema additions (types, parse builder, TRACKS), orientation content for
  all 27 lessons (23 shipped + the 4 checkpoint concepts landing on
  `feat/item-mix`), track syllabus front matter for all 4 shipped tracks,
  syllabus + per-track numbering in the UI, a `/topics` index route,
  structure-contract tests, front matter + orientation requirements for the 4
  planned tracks (css, html-a11y, motion, ts-deepening) and the deferred ones.
- OUT: resequencing `num`, rewriting lesson bodies, touching items/variants
  (compare conversions, debriefs, and checkpoint ITEMS are `feat/item-mix`'s
  work — this spec only adds orientation and syllabus placement to the
  checkpoint CONCEPTS after they exist), the DOM harness, anything in
  `src/engine/` or `src/sandbox/`.

## 3. Schema changes (`src/types.ts`)

Additive only. Exact definitions:

```ts
/** Rendered between the lesson title and the body: the on-ramp the body
 * assumes. hook = the pain in the reader's life; what = plain-language
 * definition of the concept with zero undefined jargon; terms = every term of
 * art the body uses before defining. Objectives and prerequisite links are NOT
 * duplicated here — the UI composes them from meta. */
export interface Orientation {
  hook: Paragraph;
  what: Paragraph;
  terms: { term: string; def: Paragraph }[];
}

// Concept gains (required — the structure test enforces presence on every
// concept in CONCEPTS, checkpoints included):
//   orientation: Orientation;

// ConceptMeta gains (optional):
//   /** Cross-track "helpful before this" — soft, never gates. Same-track hard
//    *  gates stay in `prerequisites`. */
//   recommends?: string[];

export interface TrackSection {
  title: string; // e.g. "Renders and closures"
  goal: string; // one sentence: what this section makes you able to do
  conceptIds: string[]; // ordered; display order within the track
}
```

`TrackMeta` (in `src/content/concepts.ts`) gains:

```ts
export interface TrackMeta {
  id: TrackId;
  label: string;
  blurb: string; // stays; card-level copy
  audience: string; // who this track is for, one sentence
  outcomes: string[]; // 3-4 "after this track you can …" statements
  assumes: string[]; // entry requirements in plain words (may name tracks)
  sections: TrackSection[]; // ordered syllabus; every track concept exactly once
  startHereId: string; // first concept of the first section; must have no hard prereqs
}
```

Builder in `src/content/parse.ts` (backtick spans parse as inline code, same as
everything else):

```ts
export const ORI = (o: {
  hook: string;
  what: string;
  terms?: [string, string][];
}): Orientation => ({
  hook: P([o.hook])[0],
  what: P([o.what])[0],
  terms: (o.terms ?? []).map(([term, def]) => ({ term, def: P([def])[0] })),
});
```

Numbering: `num` is demoted to a stable internal sort key (scheduler-neutral,
keeps content diffs small). Display derives from the syllabus. Add to
`src/content/concepts.ts`:

```ts
/** Concepts of a track in syllabus (display) order. */
export const trackConcepts = (trackId: TrackId): Concept[] => /* flatten sections */;
/** 1-based position and count within the concept's own track, syllabus order. */
export const lessonPos = (c: Concept): { i: number; n: number } => …;
```

Bump `CONTENT_VERSION` to 3 with a comment: "v3 adds orientation and the course
layer (tracks/sections/topic index)."

## 4. UI surfaces

**LessonView** (`src/components/lesson/LessonView.tsx`)

- Replace the raw `{c.num} · {c.title}` breadcrumb text with
  `{track.label} · Lesson {i} of {n}` from `lessonPos`.
- Between `<h1>{c.lessonTitle}</h1>` and the body, render the orientation
  header, in this order:
  1. hook (italic or visually distinct lead paragraph),
  2. what (normal paragraph),
  3. "You'll be able to:" — `meta.objectives` as a short list (this is the
     first time objectives are surfaced anywhere),
  4. prerequisite line — from `meta.prerequisites` (hard): "Do X first" with
     `NavLink`s to those lessons; from `meta.recommends` (soft): "Helpful
     before this: Y (JavaScript track)". If both empty: "Stands on its own."
  5. terms — a compact "Terms used here" strip/box: `term — def` lines.
- Visual: a bordered container in the existing style system (`ui.module.css`
  class, not `st()` one-offs, per the CSS-modules convention in TODO.md).
  Collapsed is NOT allowed — the whole point is that it's read first.

**TrackView** (`src/components/home/TrackView.tsx`)

- Header: label, blurb, then `audience`, `outcomes` ("After this track you
  can …"), `assumes` ("You'll want …").
- Body: render `sections` in order — section title + goal, then that section's
  `ConceptCard`s in section order (not `num` order).
- `ConceptCard`: replace the global `num` badge with per-track position from
  `lessonPos`; add the concept's `difficulty` as a small tag; a "start here"
  affordance on `startHereId` when the learner has zero reps in the track.

**Topic index** — new route `/topics`

- Build the index at module load in `src/content/concepts.ts`:
  `topicIndex(): { topic: string; conceptIds: string[] }[]` — union of
  `meta.tags` and lowercased `orientation.terms[].term`, alphabetized,
  each topic listing the concepts that carry it.
- New `TopicsView` component: alphabetical topic list, each topic linking to
  its lessons (title + track label). Add a header/nav entry.
- Router: routes table, `backLabel`, per-route meta in `metaFor`, AND the
  postbuild prerender's static-route list (currently 29 routes — the
  index.html sentinel byte-comparison test will fail if you forget; that is by
  design, see REVIEW-FIXES-LOG session 12).

**Skill map** (`SkillMapDrawer`): switch its per-track listing to syllabus
order via `trackConcepts` so map and track page can't disagree.

## 5. Lesson anatomy standard (applies to all current and future lessons)

Canonical order — the structure test enforces 1 and the review checklist
enforces the rest. Checkpoint concepts are exempt from 3–5 (their lessonBody
is deliberately short per the item-mix template: what a checkpoint is, no new
material); 1, 2, 6, 7 still apply to them:

1. `orientation` (hook → what → objectives → prereqs → terms; rendered from
   schema, see §4)
2. `{ model }` line (exists in all 23 — unchanged)
3. Mechanism: 3–6 moves, at least one `reveal` or `run` (exists — unchanged)
4. `pitfall` callout(s) (exists — unchanged)
5. Optional `deepdive` (exists — unchanged)
6. Decision-rule closing paragraph (exists — unchanged)
7. Example runner + bridge to the challenge (exists — unchanged)

Authoring rules for orientation copy:

- `hook`: 1–2 sentences, second person, names a bug or moment the reader has
  lived ("You returned a value from `forEach` and got `undefined`…"). Never
  starts with the concept's name.
- `what`: 1–3 sentences defining the concept in words a learner one step below
  the lesson's difficulty already knows. Every term of art it uses must be in
  `terms` or common knowledge at that level.
- `terms`: every term the BODY uses before defining it inline. Defs ≤ 2 lines,
  plain language, backticks for code. Do not re-define a term the same track
  already defined in an earlier lesson **when that lesson is a hard prereq** —
  link instead via the prereq line.
- Cross-track dependence is `meta.recommends`, never `prerequisites` (gating
  stays per-track).
- No forward references to unshipped tracks or lessons.

## 6. Work orders — all 27 lessons (23 shipped + 4 checkpoints)

Copy below is directive, not final prose: the actual sentences follow
`docs/EDITORIAL-STANDARD.md` (which replaced the "house voice" this line
used to point at), but every listed term must
appear and every listed link must exist. `recommends` additions are schema
edits in the same content branch.

### JavaScript (branch `content/orientation-js`)

**js/closures (01)** — hard prereqs: none · recommends: none

- hook angle: two counters that increment each other / a callback that logs a
  value from the past.
- what: a closure is a function that keeps access to the variables of the place
  it was created, even after that place has finished running.
- terms: `closure`, `binding` (a declared name's storage slot — the body leans
  on this word from sentence one), `capture`, `factory function`.

**js/arrays (02)** — hard: none · recommends: none

- hook: you returned a value inside `forEach` and got `undefined`; or a `map`
  full of `undefined`s because the callback didn't return.
- what: the three core array verbs differ only in what they hand back — that
  single contract is the lesson.
- terms: `callback`, `accumulator`, `chaining`.

**js/promises (03)** — hard: `arrays` (exists) · recommends: none

- hook: your `console.log`s printed in an order you didn't write.
- what: a promise is a placeholder for a value that isn't ready; the runtime
  runs finished-promise callbacks on a separate, higher-priority queue.
- terms: `event loop`, `macrotask`, `microtask`, `settled/fulfilled/rejected`.
  (The body uses macrotask/microtask from its first paragraph.)

**js/this (04)** — hard: `closures` (exists) · recommends: none

- hook: the method worked until you passed it as a callback; then `this` was
  `undefined`.
- what: `this` is an extra argument that the call decides, not the function.
- terms: `call-site`, `method extraction`, `arrow function` (lexical `this`),
  `strict mode` (if the body mentions default binding).

**js/coercion (05)** — hard: none · recommends: none

- hook: `'' == 0` is true, and an `if` treated your `0` like it wasn't there.
- what: `==` converts before comparing, `===` never converts, and conditionals
  use a third rule (truthiness) that matches neither.
- terms: `coercion`, `truthy/falsy`, `NaN`.

**js/tdz (06)** — hard: none · recommends: none

- hook: one variable read `undefined`, the same read a line earlier threw a
  ReferenceError — different declarations, different failures.
- what: declarations are registered before any line runs; the kinds differ in
  what state the name starts in.
- terms: `hoisting`, `temporal dead zone (TDZ)`, `function scope` vs
  `block scope`, `shadowing`.

### React (branch `content/orientation-react`)

Track-level `assumes` carries the JS baseline; the per-lesson `recommends`
point at specific JS lessons.

**react/r-stale (07)** — hard: none · **add `recommends: ['closures']`** (the
body literally says "it is the closures lesson" — make that a link, not an
aside)

- hook: an interval counter that climbs to 1 and sticks.
- what: every render is a fresh function call; every callback made during it
  keeps that call's values forever.
- terms: `render`, `commit`, `effect`, `mount/unmount`, `stale closure`.

**react/r-deps (08)** — hard: `r-stale` (exists) · **add
`recommends: ['coercion']`** (`Object.is` vs `===` is the coercion lesson's
territory)

- hook: an effect that re-runs every render even though "nothing changed" —
  because a new object is never the old object.
- what: the deps array is the effect's re-run policy, compared slot by slot
  with `Object.is`.
- terms: `dependency array`, `Object.is`, `referential identity`.

**react/r-batch (09)** — hard: none · recommends: none

- hook: three `setCount(count + 1)` calls, one increment.
- what: a set call queues an update; the queue is applied at the next render,
  so nothing you can read changes mid-handler.
- terms: `queue/batching`, `updater function`, `render commit`.

**react/r-ref (10)** — hard: none · recommends: none

- hook: you stored a value in state and got a render loop — or in a local and
  it vanished every render.
- what: three boxes (local, state, ref) sorted by two questions: survives the
  next render? triggers one when written?
- terms: `ref`, `re-render`, `mutable box`.

**react/r-cleanup (11)** — hard: `r-deps` (exists) · recommends: none

- hook: duplicate subscriptions / a listener that outlived its component.
- what: whatever an effect returns is its cleanup, and it runs paired with its
  own render's setup — old cleanup before new setup.
- terms: `cleanup`, `unmount`, `subscription`.

**react/r-memo (12)** — hard: `r-deps` (exists) · recommends: none

- hook: you wrapped a child in `memo` and it re-rendered anyway — the object
  prop was rebuilt every render.
- what: `useMemo` trades a deps comparison for a recompute, buying either
  skipped work or a stable reference.
- terms: `memoization`, `referential identity` (link back to r-deps rather than
  re-defining — hard prereq).

### Vue (branch `content/orientation-vue`)

**vue/v-ref (13)** — hard: none · **add `recommends: ['closures']`** (the body
frames refs as "the JS closures lesson wearing Vue clothes")

- hook: you copied `count.value` into a variable and the view went dead.
- what: reactivity means Vue watches reads and writes to decide what to update;
  a ref is the one-property box that makes a primitive watchable.
- terms: `reactivity`, `ref`, `tracking`, `subscriber/effect`,
  `template unwrap`.

**vue/v-destructure (14)** — hard: `v-ref` (exists) · recommends: none

- hook: `const { count } = state` and updates stopped arriving.
- what: tracking lives in the property read on the proxy; destructuring does
  that read once and hands you a dead value.
- terms: `Proxy`, `property get`, `toRefs`.

**vue/v-computed (15)** — hard: `v-ref` (exists) · recommends: none

- hook: you expected the computed to run when you wrote the source — it ran
  when something read it.
- what: a computed is lazy and cached: first read runs it, writes only mark it
  dirty, next read recomputes.
- terms: `lazy`, `cached`, `dirty flag`, `derived state`.

**vue/v-watch (16)** — hard: `v-ref` (exists) · recommends: none

- hook: your `watch` stayed silent at setup and you didn't know why — or your
  `watchEffect` fired on things you never listed.
- what: two watcher contracts — eager-and-broad vs lazy-and-precise.
- terms: `watcher`, `source`, `eager vs lazy`, `immediate`.

**vue/v-deep (17)** — hard: `v-destructure` (exists) · recommends: none

- hook: you mutated a nested field inside a `shallowRef` and nothing moved.
- what: deep reactivity tracks every nested property; shallow tracks only the
  reference — one visible move: replace the whole value.
- terms: `deep vs shallow`, `shallowRef`, `nested tracking`.

**vue/v-flush (18)** — hard: `v-watch` (exists) · **add
`recommends: ['promises']`** (the flush IS the microtask queue — the JS lesson
is the mechanism)

- hook: you wrote state, read the DOM on the next line, and got the old frame.
- what: writes are synchronous, reactions are batched onto one microtask flush;
  `nextTick` is your appointment after it.
- terms: `flush`, `microtask` (link to js/promises instead of re-defining),
  `nextTick`.

### TypeScript (branch `content/orientation-ts`)

**ts/t-narrow (19)** — hard: none · **add `recommends: ['coercion']`** (the
`typeof` liars — `null`, arrays, `NaN` — are the same runtime facts)

- hook: it compiled clean and still blew up on real API data.
- what: types are erased at compile time; narrowing is the checker trusting the
  runtime checks you actually wrote, so the guard is the only protection that
  ships.
- terms: `union type`, `narrowing`, `type guard`, `control-flow analysis`,
  `erasure`, `the checker`.

**ts/t-union (20)** — hard: `t-narrow` (exists) · recommends: none

- hook: a bag of optional fields where illegal combinations type-checked fine.
- what: a discriminated union gives every variant one shared literal field;
  read it first and everything else follows.
- terms: `discriminant`, `literal type`, `variant`.

**ts/t-exhaust (21)** — hard: `t-union` (exists) · recommends: none

- hook: you added a variant and every switch silently fell through.
- what: `never` is the type of nothing-left-over; parking a `never` assertion
  in the default turns a missing case into a compile error.
- terms: `never`, `exhaustiveness`, `assertNever`.

**ts/t-structural (22)** — hard: none · recommends: none

- hook: a function accepted an object you never meant it to take — the shape
  matched, the name didn't matter.
- what: compatibility is decided by members, not names — unlike Java/C#-style
  nominal systems.
- terms: `structural vs nominal typing`, `excess-property check`, `shape`.

**ts/t-unknown (23)** — hard: `t-narrow` (exists) · recommends: none

- hook: the crash was three calls away from the `JSON.parse` that caused it.
- what: `any` and `unknown` both mean "could be anything" — they differ in who
  pays, and where.
- terms: `any`, `unknown`, `boundary`, `validation`.

### Checkpoints (all four; author orientation in each track's content branch,

AFTER `feat/item-mix` has landed the concepts)

Same template for `js-checkpoint`, `react-checkpoint`, `vue-checkpoint`,
`ts-checkpoint` — hard prereqs are whatever `feat/item-mix` shipped (2–4
in-track ids); recommends: none.

- hook angle: you can pass each mechanic's lesson on its own — real bugs
  arrive with two or three of them tangled together.
- what: a checkpoint is a review that deliberately mixes several earlier
  concepts in one file, because retrieval that has to pick the right mechanic
  is what makes it stick.
- terms: `mixed retrieval` (recalling under interference, several concepts at
  once), `interleaving`. Keep orientation SHORT here — the checkpoint's
  lessonBody already explains the why; orientation must not duplicate it,
  just frame it and let the prereq line (rendered from `meta.prerequisites`)
  name what it spans.

## 7. Track front matter — all four shipped tracks

Section grouping only; display order within a track becomes syllabus order.
The orders below respect every existing hard prerequisite (verified against
`meta.prerequisites` in the audit). `num` values do not change; the item-mix
checkpoints continue the internal sequence ('24'–'27') and are never displayed.
Every track ends with a one-concept "Checkpoint" section — always last, after
every possible prerequisite.

**js — JavaScript**

- audience: "You write JavaScript regularly but keep re-debugging the same six
  mechanics."
- outcomes: read any closure and say what it sees · predict async log order ·
  pick the right array verb without checking MDN · explain `this` from the
  call-site alone.
- assumes: variables, functions, objects/arrays; no framework knowledge.
- startHereId: `closures`
- sections:
  1. "State and functions" — goal: know what a function can see and keep —
     `['closures', 'this']`
  2. "Data and time" — goal: know what comes back, and when — `['arrays', 'promises']`
  3. "The rules under the syntax" — goal: know what the engine did before your
     first line ran — `['coercion', 'tdz']`
  4. "Checkpoint" — goal: prove the mechanics hold when they arrive together —
     `['js-checkpoint']`

**react — React**

- audience: "You ship React but effects, deps, and stale state still bite."
- outcomes: diagnose any stale-closure bug · write deps arrays deliberately ·
  choose local/state/ref on purpose · make memoization actually memoize.
- assumes: components + JSX basics; the JS track's closures lesson pays off
  here (say so).
- startHereId: `r-batch`
- sections:
  1. "State fundamentals" — goal: know when a set call becomes a value, and
     which box to keep it in — `['r-batch', 'r-ref']`
  2. "Effects and closures" — goal: know which render your effect is living
     in — `['r-stale', 'r-deps']`
  3. "Lifecycle and identity" — goal: pair setups with cleanups and stop
     fake-memoizing — `['r-cleanup', 'r-memo']`
  4. "Checkpoint" — goal: mixed retrieval across the track —
     `['react-checkpoint']`

Note: syllabus order (r-batch first) differs from `num` order (r-stale is 07).
That is intentional — foundational before intermediate — and is exactly why
display order must come from sections, not `num`. The map's "recommended next"
logic is unaffected (it reads prerequisites, not display order).

**vue — Vue**

- audience: "You use the Composition API but reactivity still disconnects
  silently on you."
- outcomes: never lose reactivity to a copy-out again · know when computeds and
  watchers actually run · pick deep vs shallow deliberately · read the DOM at
  the right moment.
- assumes: Vue SFC basics; JS closures help (say so).
- startHereId: `v-ref`
- sections:
  1. "The box and the wire" — goal: hold the ref, not a photocopy —
     `['v-ref', 'v-destructure']`
  2. "Derived state and watchers" — goal: know what runs, on which read or
     write — `['v-computed', 'v-watch']`
  3. "Depth and timing" — goal: know how far tracking reaches and when
     reactions land — `['v-deep', 'v-flush']`
  4. "Checkpoint" — goal: mixed retrieval across the track —
     `['vue-checkpoint']`

**ts — TypeScript**

- audience: "You write TypeScript but runtime data keeps embarrassing your
  types."
- outcomes: write guards the checker trusts · model variants as discriminated
  unions · make missing cases compile errors · quarantine `any` at the
  boundary.
- assumes: comfortable JS; the js track's coercion lesson sharpens the `typeof`
  material.
- startHereId: `t-narrow`
- sections:
  1. "Guards and unions" — goal: make runtime checks the checker can believe —
     `['t-narrow', 't-union', 't-exhaust']`
  2. "The shape of trust" — goal: know what the type system matches and where
     its guarantees end — `['t-structural', 't-unknown']`
  3. "Checkpoint" — goal: mixed retrieval across the track —
     `['ts-checkpoint']`

(The ts deepening section from §8, when it ships, is INSERTED before the
Checkpoint section, and the checkpoint stays last.)

## 8. Planned tracks — same schema from day one

> **Superseded. Do not author from this section.** The slates below are a
> draft from 2026-08-02 and `docs/runtime-completion-plan.md` §4 drafted a
> different one. `docs/curriculum-roadmap.md` reconciles them and is now the
> only file with authority over what comes next and which concepts it holds.
> This section is kept as history because the reasoning behind the section
> shapes and the orientation-term lists is still worth reading.

These do not exist in `src/content/` yet. Their item-level specs live in
the companion file's Part 4. This section adds the
course layer those specs are missing; when authoring begins, every concept
ships with `orientation` and every track ships with full `TrackMeta` front
matter — the structure tests will enforce it automatically since they run over
`CONCEPTS`/`TRACKS`. Also **amend Part 4 of that companion file** with a
pointer to this spec so no future author starts without it.

**css — CSS & Layout** (8 starter concepts, runtime `dom`, build first)

- audience: "You can style a page but layout still feels like guessing."
- outcomes: predict which rule wins · size boxes without off-by-padding bugs ·
  choose flex vs grid on purpose · build layouts that survive 320px.
- assumes: HTML basics; no JS needed.
- startHereId: `c-cascade`
- sections:
  1. "Foundations" — goal: know which declaration wins and how big the box
     really is — `['c-cascade', 'c-box', 'c-flow']`
  2. "Layout systems" — goal: place things deliberately in one or two
     dimensions — `['c-flex', 'c-grid', 'c-grid-vs-flex']`
  3. "Robust layout" — goal: survive stacking contexts and small screens —
     `['c-position', 'c-responsive']`
- orientation notes: define `cascade`, `specificity`, `box model`,
  `formatting context`, `stacking context`, `main/cross axis`, `track/line`
  at first use. Hooks come from the item specs' bug scenarios (e.g. the
  z-index that can't win).

**html-a11y — Semantic HTML & Accessibility** (7 starter, runtime `dom` + choose)

- audience: "You build UI and want it to hold up for keyboards and screen
  readers — with honest grading, not a badge."
- outcomes: structure a document machines can navigate · label every control ·
  keep tab order sane · make the button/link call correctly every time.
- assumes: HTML basics; css track not required.
- startHereId: `h-landmarks`
- sections:
  1. "Structure" — goal: give the page a skeleton assistive tech can walk —
     `['h-landmarks', 'h-headings']`
  2. "Interactive" — goal: every control reachable, operable, and labeled —
     `['h-forms', 'h-button-link', 'h-focus']`
  3. "Names and media" — goal: everything announces as what it is —
     `['h-names', 'h-images']`
- track-wide copy rule (from the companion file, repeat in front matter):
  "passing checks ≠ proven accessible."
- orientation terms: `landmark`, `accessible name`, `role`, `tab order`,
  `focusable`, `label association`.

**motion — Motion & Animation** (6 starter, runtime `dom`, after css)

- proposed ids (companion file names none — these are now canonical):
  `m-transitions`, `m-compositor`, `m-keyframes`, `m-waapi`, `m-flip`,
  `m-reduced`.
- audience: "You can animate, but jank and snap-backs keep shipping."
- outcomes: pick transition vs animation on purpose · animate what compositors
  like · end animations where they should end · respect reduced-motion.
- assumes: css track sections 1–2.
- startHereId: `m-transitions`
- sections:
  1. "The two engines" — `['m-transitions', 'm-compositor']`
  2. "Authoring" — `['m-keyframes', 'm-waapi']`
  3. "Judgment" — `['m-flip', 'm-reduced']`
- orientation terms: `transition`, `keyframe`, `fill mode`, `compositor`,
  `layout property`, `FLIP`, `prefers-reduced-motion`.

**ts deepening** (5 concepts, worker runtime, no new infra)

- Not a new track: a new SECTION inserted into the ts track BEFORE its
  Checkpoint section —
  "Generics and utilities" — goal: write types that write themselves —
  proposed ids `['t-generics', 't-utility', 't-guards-compose', 't-satisfies',
't-template']` (canonical as of this spec).
- Each needs orientation like any concept; `t-generics` gets
  hard prereq `t-narrow`; the rest chain within the section as authored.
- Mix warning: adding 5 concepts' items to the ts track moves its bucket
  shares — re-run the band math (item-mix bands are enforced per track) and
  plan the 5 concepts' item kinds to keep predict/fix/implement/compare/
  cumulative inside tolerance before authoring.

**Item-mix ripple — applies to every planned track above.** The band tests
and "exactly one checkpoint per track" test from `feat/item-mix` run over ALL
tracks in `CONCEPTS`. A new track that ships without a checkpoint concept and
a mix-compliant item spread goes red in the gate on arrival. Therefore:

- Each planned track ships a checkpoint concept in a final "Checkpoint"
  section from day one — canonical ids: `c-checkpoint`, `h-checkpoint`,
  `m-checkpoint` (nums continue the global sequence at authoring time).
- Each planned track's item plan must include `compare` items (the companion
  file's Part 4 kind-lists predate the compare kind — amend them during the
  §10 PR 5 companion-file edit).
- The `choose` kind (DOM-harness spec, html-a11y) has no `mixBucket` mapping
  yet. Decision: `choose` maps to the compare-explain bucket (same
  select-a-claim mechanic); add the mapping to `scripts/counts-lib.ts` in the
  DOM-harness PR, not before — an unreferenced enum case now would just rot.

**nextjs / build-tooling** — stay DEFERRED (per companion file: not honestly
gradable in a browser sandbox until Part B Tier 2). Do not add front matter,
do not announce. Listed here only so no one mistakes their absence for an
oversight.

## 9. Tests and acceptance (structure contract)

Extend `src/content/meta.test.ts` (same style as the existing meta tests):

1. Every concept has `orientation`; `hook` and `what` are nonempty; every
   `terms` entry has nonempty `term` and `def`.
2. Every track's `sections` partition exactly the set of that track's concepts
   in `CONCEPTS` — no missing, no duplicates, no foreign ids.
3. `startHereId` is the first concept of the first section and has
   `meta.prerequisites.length === 0`.
4. Every `meta.recommends` id exists in `CONCEPTS` and is in a DIFFERENT track
   (same-track dependence must be `prerequisites`).
5. Every `meta.prerequisites` id exists and is in the SAME track (this rule is
   implicit today — make it enforced).
6. `topicIndex()` is nonempty, alphabetized, every conceptId resolves.
7. Existing invariants (objectives count, tags, etc.) untouched and green —
   which now includes the item-mix band tests and checkpoint test: additive
   only, same file, never weakened.
8. Every `checkpoint: true` concept is the sole member of its track's final
   section.
9. Orientation applies to checkpoints like any concept (the §10 allowlist
   covers all 27 until the content branches land).

Gate (from AGENTS.md — all of it, on every branch):
`npx vitest run && npx tsc --noEmit && npx tsc -p e2e/tsconfig.json --noEmit && npm run lint && npm run build`
plus `npx vitest run src/sandbox/selftest.test.ts` must pass WITHOUT
modification — if a selftest fails, content code was touched by mistake; revert.
Run `npm run test:e2e` before the UI PR (it touches affordance copy and adds a
route — that's squarely in the "run it yourself" category; see AGENTS.md).
The prerender route-count and index.html sentinel test must be updated for
`/topics`: +1 on whatever count `feat/item-mix` left (its four checkpoint
concepts add four lesson routes to the 29 that existed at audit time). Don't
hardcode from this spec — the sentinel test enforces the exact number.

Manual review checklist per lesson (not automatable — do it in the PR
description, one line per lesson):

- hook names a lived bug, not the concept
- what uses no term that isn't in terms/common knowledge
- every listed term from §6 present
- prereq/recommends links resolve to the intended lessons

## 10. Execution order (five PRs, smallest risk first)

0. Precondition: `feat/item-mix` is merged to `main` (§0). Verify before
   branching: `git log main --oneline | head` shows the item-mix merge, the
   band tests are green on `main`, and `git status` in whatever checkout you
   use is clean. All five branches below fork from that `main`.
1. `feat/course-structure-schema` — types.ts, parse.ts `ORI`, concepts.ts
   (TrackMeta fields + `trackConcepts`/`lessonPos`/`topicIndex` +
   CONTENT_VERSION 3), TRACKS front matter from §7 including checkpoint
   sections + refreshed blurbs (§0 — absorbs the item-mix handoff's blurb
   suggestion), meta.test.ts contract
   (tests 2–9 active; test 1 gated behind a temporary allowlist that shrinks
   as content branches land — delete the allowlist in PR 5).
2. `feat/course-structure-ui` — LessonView orientation header + position line,
   TrackView syllabus, ConceptCard per-track numbering, TopicsView + route +
   metaFor + prerender list, SkillMapDrawer ordering. E2E run required.
3. `content/orientation-js` + `content/orientation-react` — §6 work orders
   including each track's checkpoint; remove those tracks from the allowlist.
4. `content/orientation-vue` + `content/orientation-ts` — same.
5. Cleanup — delete allowlist (test 1 now unconditional), regenerate counts
   (`npm run generate:counts`), audit README.md / docs/SANDBOX.md prose
   against the generated numbers (**27 concepts, 131 graded items** — if
   item-mix shipped the handoff's "26", fix it here), tick TODO.md, and amend
   the companion file's Part 4 with the §8 front matter, the per-track
   checkpoint ids, compare-kind additions to its item lists, the
   `choose`→compare bucket decision, and a pointer to this spec.

Branch rules, commit style, and "nothing under src/ on main" are in AGENTS.md
— follow them exactly. One more repo-specific caution: the header comment in
`tracks/js.ts` says "do not hand-edit prose" — that rule protects CALIBRATED
material (stubs/tests/expected). Orientation additions are new, uncalibrated
fields; adding them via the L()/ORI() builders is the sanctioned path, exactly
like the 2026 lesson-accuracy pass that bumped CONTENT_VERSION to 2. Leave the
comment intact.

## 11. Definition of done

- All 27 concepts (including the four checkpoints) have orientation rendered
  above the body; objectives visible in-app for the first time;
  prereq/recommends links navigable.
- All 4 track pages show audience/outcomes/assumes and a sectioned syllabus
  ending in a Checkpoint section, with per-track numbering ("Lesson 2 of 7"),
  no global `num` visible anywhere.
- Item-mix band tests, checkpoint test, and structure contract all green in
  the same `meta.test.ts`; README/SANDBOX prose matches generated counts
  (27 / 131).
- `/topics` lists every tag+term alphabetically and links into lessons.
- Structure contract green with the allowlist deleted; selftest green
  untouched; full gate green; e2e green on all three engines; prerender
  sentinel test green at 30 routes.
- Companion file amended so the css/html-a11y/motion/ts-deepening authors
  inherit the standard automatically.
