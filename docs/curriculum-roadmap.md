# Curriculum roadmap

**This file is the only authority on what tracks come next and which concepts
they contain.** Two earlier documents drafted future slates and disagreed with
each other; both now point here. If you are about to author a new track, this
is the file to read, and the file to amend if the plan changes.

- `docs/course-structure-spec.md` §8 — the course-layer draft, kept as history
- `docs/runtime-completion-plan.md` §4 (Phase C) — the runtime draft, kept as
  history

Written 2026-08-08, after the second pedagogical audit. Amended 2026-08-12
for the audience expansion (`docs/audience-expansion-plan.md`): two new
sections inside shipped tracks (§10, §11) now come first, and the Phase C
tracks follow the pilot.

---

## 1. Shipped

Launch scope frozen July 2026; React gained three section checkpoints in
August (#44). Four tracks, 30 concepts — `docs/counts.generated.md` is
generated and outranks this table.

| Track | Concepts                               | Runtime      |
| ----- | -------------------------------------- | ------------ |
| js    | 6 + checkpoint                         | `worker-js`  |
| react | 6 + 3 section checkpoints + checkpoint | `react`      |
| vue   | 6 + checkpoint                         | `vue`        |
| ts    | 5 + checkpoint                         | `typescript` |

Nothing here is open. Changes to a shipped track are content work, not
roadmap work.

## 2. What comes next, in order

1. **js bridge** — a new SECTION at the head of the existing js track, for
   programmers arriving from another language. Slate in §10. The pilot's
   front door (`audience-expansion-plan.md` §5, Wave 3).
2. **react foundations** — a new SECTION at the head of the existing react
   track. Slate in §11. Pilot Wave 4.
3. **dom** — slate fixed, see §3. The `dom` runtime shipped in PR #20; its
   first content is the js bridge's browser lessons (§10), and this track
   then deepens it.
4. **css** — slate signed off (D14, 2026-08-08), see §4.
5. **html-a11y** — slate PARKED on a real conflict, see §5. Resolve with
   Randall before authoring.
6. **motion** — after css, since it assumes css sections 1 and 2. Slate in §6.
7. **ts deepening** — a new SECTION inside the existing ts track, not a new
   track. §7. Sequenced alongside the ts foundations work after the pilot
   verdict.

Vue and ts foundations sections (same model as §10 and §11) are adopted in
direction but deliberately not slated here until the pilot verdict
(`audience-expansion-plan.md` §6).

Deferred with no date: `nextjs`, build tooling. Neither can be graded honestly
in a browser sandbox today, which is the whole reason they are deferred.

## 3. dom — the DOM, directly (fixed)

Six concepts plus a checkpoint, runtime `dom`. This slate is settled; it comes
from `runtime-completion-plan.md` §4 and nothing has argued with it.

1. Selection and traversal — `querySelector` / `closest` / `matches`
2. Events — bubbling and capture, delegation, `preventDefault` vs
   `stopPropagation`
3. Mutation and batching — fragments, reflow, reads-then-writes
4. Forms and `FormData`
5. Focus management — `tabindex`, roving focus, `activeElement`
6. Observers — `MutationObserver` / `IntersectionObserver` basics. Ship this
   one only if it is honestly assertable in the harness; if it turns out
   flaky, swap it for a `dataset` and attributes concept rather than shipping
   a test that passes for the wrong reason.
7. Checkpoint

Calibration: `e2e/dom-calibration.spec.ts`, not the vitest selftest. Node has
no layout, so a dom-track concept is only calibrated in a real browser. Run
`npm run test:e2e -- dom-calibration` while authoring and the full suite before
merge.

## 4. css — CSS and layout (signed off — D14, 2026-08-08)

The recommendation below was signed off by Randall on 2026-08-08 as decision
D14 (recorded in the retired post-review plan, carried forward by
`audience-expansion-plan.md` E13). It is the slate.

### The two existing drafts

**A. `course-structure-spec.md` §8 — 8 concepts + checkpoint**

`c-cascade`, `c-box`, `c-flow`, `c-flex`, `c-grid`, `c-grid-vs-flex`,
`c-position`, `c-responsive`, `c-checkpoint`. Sections: Foundations / Layout
systems / Robust layout / Checkpoint.

**B. `runtime-completion-plan.md` §4 — 6 concepts + checkpoint**

Specificity and the cascade including `@layer`; box model and sizing; flexbox
resolution; grid placement; stacking contexts and `z-index`; custom properties
and inheritance; checkpoint.

### The delta, explicitly

Both slates share: cascade/specificity, box model, flex, grid, and stacking
(A calls it `c-position`).

- **A adds** `c-flow` (formatting contexts), `c-grid-vs-flex` (choosing
  between them), `c-responsive` (surviving 320px).
- **B adds** `@layer` (folded into its cascade concept) and custom properties
  with inheritance.

### Recommendation: seven concepts plus a checkpoint

Take B's slate, add A's `c-flow`, drop A's other two.

1. `c-cascade` — specificity, the cascade, `@layer`
2. `c-box` — box model and sizing, `box-sizing`, min/max clamps
3. `c-flow` — formatting contexts and margin collapsing
4. `c-flex` — how flexbox resolves sizes
5. `c-grid` — grid placement
6. `c-stack` — stacking contexts and `z-index`
7. `c-vars` — custom properties and inheritance
8. `c-checkpoint`

Why:

- **The grading substrate decides what can be taught.** Every css claim
  asserts through `getComputedStyle` or layout metrics in a fixed 800x600
  harness viewport. `c-responsive` is about behaviour across viewport widths,
  which that harness pins to one; `c-grid-vs-flex` is a judgment call, and a
  judgment cannot fail a test suite. Both would end up graded on some proxy
  for the thing they claim to teach, which is exactly the failure the
  calibration contract exists to prevent. The judgment they carry belongs in
  the `c-flex` and `c-grid` lesson prose and in checkpoint items that mix
  them.
- **`c-flow` earns its place.** Margin collapsing and block formatting
  contexts are assertable through layout metrics, and they are the mechanic
  that makes box-model bugs make sense rather than feel arbitrary. It is the
  most re-debugged idea in A's list.
- **`c-vars` earns its place.** Custom properties resolve through
  `getComputedStyle`, they are current practice, and "why didn't my variable
  apply" is a real and repeated bug.
- **Seven is a deliberate stretch, not drift.** Every shipped track is six
  concepts plus a checkpoint. Seven is the smallest slate that covers the
  cascade, the box, both layout systems, stacking and custom properties
  without teaching two of them in one lesson.

Pin the 800x600 viewport in the prose of any item where the number matters.

## 5. html-a11y — semantic HTML and accessibility (PARKED — sign-off conflict)

A conflict exists and is deliberately unresolved. Decision D15 (Randall,
2026-08-08) signed off an eight-item sequence — accessible naming, labels,
native controls, headings/landmarks/structure, keyboard/focus, state
semantics, bounded live regions, auditing — while the recommendation below
argues six concepts, folds ARIA states into `h-names`, and sends live regions
to backlog on harness-honesty grounds. Both cannot be the slate. Resolve with
Randall before a11y authoring begins (`audience-expansion-plan.md` E13);
nothing sequenced earlier depends on the answer.

### The two existing drafts

**A. `course-structure-spec.md` §8 — 7 concepts + checkpoint**

`h-landmarks`, `h-headings`, `h-forms`, `h-button-link`, `h-focus`, `h-names`,
`h-images`, `h-checkpoint`. Track-wide copy rule: "passing checks is not proven
accessible."

**B. `runtime-completion-plan.md` §4 — 6 concepts + checkpoint**

Roles and accessible names (`roleOf` / `nameOf`); keyboard order and
`tabindex`; ARIA states; form labeling; live regions; `axe()` audits as the
checking vocabulary; checkpoint.

### The delta, explicitly

- **A is a curriculum**: semantic structure first, then controls, then names
  and media.
- **B is a grading vocabulary**: which library-backed assertions the items are
  allowed to make. It also carries the decision that matters most, which A
  does not state — use a standards-tested accessible-name implementation and
  axe, never a homemade one. TODO.md already commits to that.

They disagree on two concepts. B has ARIA states and live regions; A has
landmarks, headings and images.

### Recommendation: A's curriculum on B's vocabulary, six plus a checkpoint

1. `h-landmarks` — give the page a skeleton assistive tech can walk
2. `h-headings` — heading order as document structure
3. `h-names` — roles and accessible names, including image alternatives
4. `h-button-link` — the control that calls itself the wrong thing
5. `h-forms` — label association
6. `h-focus` — keyboard order, `tabindex`, focus management
7. `h-checkpoint`

Why:

- **A's concepts are the ones people re-debug.** Button-versus-link and
  heading order are the mistakes that ship; ARIA states are what people reach
  for after they have already made those mistakes. Teaching the escape hatch
  before the structure is the wrong order.
- **B's vocabulary is right and is not optional.** `roleOf` / `nameOf` from a
  standards-tested library plus `axe()` audits are how every item in this
  track asserts. Pin the axe-core version exactly in `package.json` and record
  in `docs/decisions.md` that an axe upgrade is a calibration event, because a
  verdict can change under it.
- **Live regions go to backlog.** What the harness can assert is that an
  attribute is present and that the DOM changed. What the concept claims is
  that a screen reader announced something. Those are not the same claim, and
  an item that grades the first while teaching the second is the dishonest
  kind of test this project spends a lot of effort not writing. It comes back
  when there is a way to assert the announcement.
- **ARIA states fold into `h-names`** where they are about what a control
  announces, which is the same lesson.
- **The track-wide copy rule from A stays, verbatim in the front matter:**
  passing checks is not proven accessible.

## 6. motion — motion and animation (drafted, after css)

Six concepts plus a checkpoint, runtime `dom`, assumes css sections 1 and 2.
Only one draft exists and nothing disagrees with it, so it stands as written
in `course-structure-spec.md` §8.

`m-transitions`, `m-compositor`, `m-keyframes`, `m-waapi`, `m-flip`,
`m-reduced`, `m-checkpoint`.

Sections: The two engines / Authoring / Judgment / Checkpoint.

## 7. ts deepening — a section, not a track

Five concepts inserted into the existing ts track as a new section BEFORE its
Checkpoint section. The checkpoint stays last. No new runtime, no new infra.

"Generics and utilities" — goal: write types that write themselves.
`t-generics`, `t-utility`, `t-guards-compose`, `t-satisfies`, `t-template`.

`t-generics` takes a hard prerequisite on `t-narrow`; the rest chain within
the section.

Two things this changes elsewhere and must be planned for in the same branch:

- **Mix bands.** Five more concepts of items move the ts track's bucket
  shares. Item-mix bands are enforced per track, so plan the item kinds before
  authoring and re-run `npm run generate:counts`.
- **Checkpoint coverage.** The ts checkpoint must assess every ts track
  objective (§8). Five new concepts likely means new checkpoint items and
  possibly new track objectives.

## 8. What every future track owes on arrival

The structure tests run over all of `CONCEPTS` and `TRACKS`, so a track that
skips any of this goes red in the gate the day it lands. None of it is
optional and none of it can be added later without the tests failing in
between.

- **`orientation` on every concept** — hook, plain-language "what", and a
  definition for every term of art the body uses before defining it.
- **Full `TrackMeta` front matter** — audience, outcomes, assumes, sections
  with titles and goals, `startHereId` pointing at an ungated first concept.
- **Sections that cover the track exactly once**, in the order it is taught.
  Sections own display order; `num` is an internal sort key and is shown
  nowhere.
- **Prerequisites that precede their dependents** in syllabus order, and stay
  inside the track. Cross-track dependence is `recommends`, which advises and
  never gates.
- **A final Checkpoint section** holding exactly one `checkpoint: true`
  concept, gated on every non-checkpoint concept of the track.
- **6–8 cumulative items on that final checkpoint**, each integrating at
  least two of the track's concepts where reasonable, and mechanism names
  kept out of cumulative item titles. Six excellent items beat ten
  repetitive ones; grow to eight only when genuinely strong items emerge.
- **A section checkpoint in every section** (standard as of 2026-08-12,
  `audience-expansion-plan.md` E5): at least two cumulative items,
  prerequisites = every other concept in its section, `assesses` carried,
  appearing last in its section. It never replaces the final track
  checkpoint. Existing js/vue/ts sections get theirs as retrofit riding
  with each track's expansion branch.
- **`TrackObjective` ids** (`<trackId>.<slug>`, stable forever) on every
  outcome, and `assesses` on every checkpoint item. The union of the
  checkpoint's `assesses` must cover every track objective. A track objective
  nothing assesses is a promise nothing keeps.
- **Item-mix inside the bands** for that track, verified with
  `npm run generate:counts`.
- **Full calibration**: every stub fails at least one test, every solution
  passes all of them, every predict's expected output matches real execution,
  every debrief's expert code passes the item's own suite. `worker-js`,
  `typescript`, `react` and `vue` calibrate in `src/sandbox/selftest.test.ts`;
  `dom` calibrates in `e2e/dom-calibration.spec.ts`.
- **Prose in the teaching register**, from the first draft. The four shipped
  tracks were written expert-to-expert and had to be converted concept by
  concept; a Phase C track that arrives in the old register is buying the same
  work again. The rules, in full:
  1. One idea per sentence in the first two paragraphs of every lesson.
     Density may rise after the first predict-reveal, never before.
  2. The model line states the mechanism in plain words. The aphorism version
     goes at the end of the lesson, where it reads as a payoff.
  3. Open the body with the learner's expectation and break it: you might
     expect X, it does Y, here is why.
  4. No invented load-bearing nouns. Use the word the ecosystem already uses,
     or introduce the new one in a sentence of its own first.
  5. An analogy earns its place only if every part of it maps onto a part of
     the mechanism. No scenario colour: no waiters, tellers, receptionists.
  6. Live-read versus snapshot is always link versus downloaded copy. Holding
     the variable is holding a link to a shared document, and every open shows
     the current contents; copying the value out is downloading it, accurate
     when saved and never updated after. Reintroduce it in one line per lesson
     so the lesson stands alone, and never invent a second analogy for it.
  7. Anything sequential gets a numbered replay, one step per line. The lesson
     renderer parses no markdown, so numbered steps are consecutive prose
     strings each beginning "1. ", "2. " — never one string with the numbers
     inside it, and never a markdown table.
  8. Rhetorical negation is not explanation. State it directly first; the
     sharp inversion may follow.
  9. Cross-lesson and cross-track references are optional enrichment, phrased
     "if you've done X". Review sessions and search arrivals do not come in
     track order, and cue removal strips the surrounding context on purpose.
  10. Every lesson ends with a recap: three to five plain restatements, as a
      final `Recap: (1) … (2) …` prose string.
  11. Plain word before term of art in the body. The orientation terms list is
      where the precise word gets defined.
  12. No duration claims, anywhere. `src/copy.test.ts` fails the gate on them.

  Checkpoint items are the exception to nothing above except naming: their
  prose must not gain a mechanism name or concept label, because working out
  which rule applies is the item.

New item kinds need a `mixBucket` mapping in `scripts/counts-lib.ts` before
they can ship. The `choose` kind sketched for html-a11y maps to the
compare-explain bucket, same select-a-claim mechanic; add the mapping in the
branch that first uses it, not before.

## 9. Open, and blocking

- **html-a11y slate** (§5) is parked on the D15 conflict described there. It
  blocks only a11y authoring, which is sequenced after the pilot, dom, and
  css.
- The **css slate** is signed off (§4) and no longer blocks anything.
- The **js bridge** and **react foundations** slates (§10, §11) are adopted
  working slates: author against them, and surface material deviations to
  Randall rather than improvising.

## 10. js bridge — JavaScript for programmers (adopted 2026-08-12)

A new section at the head of the js track for programmers arriving from
another language. The existing lessons become the deeper "JavaScript
Mechanics" section. Contrastive register throughout
(`audience-expansion-plan.md` E11): explain against what a Python, Java, or
C# programmer already knows, never from zero.

1. JavaScript runtimes — browser, Node, call stack, and console
2. Values, primitive types, references, and equality
3. Bindings, scope, and `let`/`const`
4. Functions, callbacks, lexical scope, and closures
5. Arrays, objects, destructuring, spread, and iteration
6. Mutation, identity, and immutable transformations
7. Modules, errors, and basic debugging
8. Promises, `async`/`await`, and browser scheduling
9. DOM events, `fetch`, and browser APIs — runtime `dom`
10. Cumulative browser application — runtime `dom`

Lessons 9 and 10 are the first `dom`-runtime content in the product and
un-skip `e2e/dom-calibration.spec.ts`; author them with
`npm run test:e2e -- dom-calibration` per §3's calibration note. Overlap with
the existing mechanics — closures appear in lesson 4 and again in depth in
the mechanics section — is deliberate: first exposure here, depth there, and
each lesson must earn its own retrieval outcome rather than restate the
other. Whether lesson 10 doubles as the section checkpoint or sits beside
one is an authoring-time call; the section-checkpoint contract (§8) applies
either way. The integration tax (§7's list: mix bands, final-checkpoint
prerequisites, objective and `assesses` coverage) is planned in the same
branch.

## 11. react foundations (adopted 2026-08-12)

A new section at the head of the react track. The existing six mechanics
become the deeper section; a React newcomer meets the render model before
being asked why a render captures a stale value.

1. Components, JSX, and the render model
2. Props, children, and composition
3. State, events, and rerendering
4. Lists, keys, and identity
5. Forms and controlled inputs
6. Derived state and one-way data flow
7. Effects as synchronization with external systems
8. Data loading, loading/error states, and cancellation
9. Context and custom hooks
10. Guided React application

The mechanics then re-gate on the foundations they assume. The stale-closure
teaching progression the mechanics inherit: a render produces a snapshot → a
callback closes over that snapshot → a delayed callback still sees it later →
the learner predicts the result → fixes it with an updater, dependency, or
ref → a later unlabeled problem requires choosing the correct strategy. Same
integration tax as §10, and the react mix bands already carry three section
checkpoints — recompute with `npm run generate:counts`, don't assume.
