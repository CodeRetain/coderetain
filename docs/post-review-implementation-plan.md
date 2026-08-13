# CodeRetain Post-Review Implementation Plan

**Version:** 3 (merged: post-review checklist + evaluation addendum + decision ledger)
**Date:** 2026-08-08
**Status:** EXECUTED / HISTORICAL (2026-08-12). Waves 1–4 merged (#41–#48, #54–#56). Superseded by `docs/audience-expansion-plan.md`, which re-sequences the remainder — Phase C now follows the audience-expansion pilot — and carries this ledger forward: D1–D17 remain binding except as amended there (E5 closes D16's Randall gate; E6 amends D17). Sections 1, 24, 26, 27, 28 and 29 remain active standards, incorporated by reference. One correction of record: the "untracked phase-c-\* specs" referenced below never existed as files anywhere; the only Phase C draft is `runtime-completion-plan.md` §4, already historical.

Superseded original status line, kept for the record: AUTHORITATIVE. Supersedes `coderetain-opus-handoff-plan.md` and item C of `docs/runtime-completion-plan.md` (items A and B of that plan are DONE; its §7 runtime-architecture decisions remain binding for runtime architecture only).

Status markers used throughout: **DONE** (merged — verify, never redo), **NEXT**, **BLOCKED**, **BACKLOG**, **SUPERSEDED**.

---

# PART I — GROUND TRUTH, DECISIONS, SEQUENCE

## I.1 Instruction to the implementing model

Execute Part II as amended by this part. The pedagogy, guardrails, and ordering logic of the original checklist stand; most of its early waves are already merged. Do not re-execute merged work. Decisions in I.4 are closed — implement, don't relitigate; if one proves unworkable in practice, stop and surface it to Randall rather than improvising.

Follow `AGENTS.md`: branch per task, PR per task, required branch prefixes, full validation gate, never push main. Check mem0 for project context at session start.

## I.2 Verified repo ground truth (2026-08-08, origin/main @ 9a9f483)

**Merged — do not redo:**

- DOM runtime (#20) — real document in a disposable iframe; `e2e/dom-calibration.spec.ts` self-skips until Phase C content exists
- Course-structure schema + UI (#21, #22)
- Orientations for all 27 lessons, orientation now required (#23–25)
- Syllabus-driven scheduler ordering (#27), challenge-heading fix (#28), scheduler copy (#29), Practice-again fix (#30)
- Curriculum roadmap consolidated to one doc (#31) — `docs/curriculum-roadmap.md` is canonical for future-track slates
- Lesson dedup js/react (#32) and vue/ts (#33)
- `TrackObjective` + `assesses` with structure tests (#34; `src/types.ts:258`, `src/content/meta.test.ts`)
- Checkpoint expansions for all four tracks with full-track prerequisite gating (#35–38)
- Mix bands re-tightened, migration list dropped (#39)
- Section-checkpoint schema, structure tests, track-page UI (#40)

**Current stable state:** 4 tracks, 27 concepts, 143 graded items, 6 cumulative items per track. `docs/counts.generated.md` is generated — trust it over any hand-written number.

**Verified still broken / not built:**

1. ~~**Skill-map focus bug is live.**~~ **FIXED (#41).** Both call sites in `SkillMapDrawer.tsx` now use `store.recommendedNext()`; the engine import is gone and an eslint override under `src/components/**` stops the next view reconstructing scheduler arguments.
2. ~~**Duration claims remain.**~~ **FIXED (#42).** Hero, five-step strip, `HOME_DESCRIPTION`, `PRACTICE_LINE`, `README.md` and the launch-copy drafts now say "short refresher"; `src/copy.test.ts` fails the gate on a new one.
3. ~~**No section-checkpoint content.**~~ **DONE (#44).** Three React section checkpoints shipped — `r-state-check`, `r-effect-check`, `r-identity-check`. Awaiting Randall's UX verdict before any other track.
4. **Waves E/F equivalents, partly built:** cold attempts (#46), cue removal (#47) and misconception metadata (#48) shipped. Still unbuilt: bounded sessions, due-day streak.
5. ~~**Doc supersession incomplete.**~~ **DONE (#43).** `docs/runtime-completion-plan.md` carries its HISTORICAL header (§7 still binding for runtime architecture, §4 pointed here), TODO.md names this file as the plan being executed, and `coderetain-opus-handoff-plan.md` was searched for across the machine and does not exist — nothing to retire.
6. **Phase C tracks not started.**

## I.3 Documentation authority

1. `docs/curriculum-roadmap.md` is canonical for future-track slates. Update it with the signed-off slates (D14, D15) if it disagrees.
2. In the plan-supersession PR: mark `docs/runtime-completion-plan.md` HISTORICAL with a pointer here; locate and retire `coderetain-opus-handoff-plan.md` if present (verify, don't assume).
3. Untracked `phase-c-*` specs: pending Wave 5 reconciliation. Do not implement as written.
4. Exactly one authoritative plan at a time. Introducing a new one requires explicitly retiring this one.

## I.4 Decision ledger — CLOSED

**Satisfied by merged work (verify only):** D3 objective IDs (#34), D4 `assesses` required on checkpoint items (#34), D5 checkpoint size (settled at 6/track with tightened bands; growth to 8 only if genuinely strong items emerge, reopening bands deliberately), D6 mix-band migration (#39).

**D1. Recommendation source of truth.** All UI consumes `store.recommendedNext()`; no component imports the engine primitive. Regression tests: fresh profile → focus Vue → Today's Session and Skill Map agree on next concept; also test focus cleared. Both call sites: SkillMapDrawer lines 24 and 151.

**D2. Duration claims.** Replace with non-quantified phrasing ("focused refresher"). No numeric duration claims anywhere without instrumentation. Clearly-historical docs may keep old wording.

**D7. Cold-attempt pass semantics** (replaces §7.3's "write a decision doc"; the design-doc PR just records these):

- Predict: exact expected-output match; any hint use → not a cold pass.
- Fix: full test suite passes; any hint use → not a cold pass.
- Implement: all required tests pass; partial completion = fail.
- Compare: correct side selected; explanation not required for pass (free text isn't reliably gradable).
- Pass with hints: mark introduced, seed FSRS with Good (not Easy), no "you didn't need the refresher" copy.
- Clean cold pass: mark introduced, seed FSRS with a native Easy first rating. No custom scheduling algorithm.
- Cold fail: preserve the attempt, route into the refresher, serve a different variant for the post-lesson retrieval where one exists.

**D8. Stability tiers.** One centralized module exports `learning | holding | durable`. Reuse the Skill Map's existing durable definition; add the holding boundary in the same module. If no shared definition exists yet: learning < 7d stability, holding 7–30d, durable > 30d; refactor the Skill Map to consume it.

**D9. Blind titles.** `blindTitle?: string`, optional. Generic-by-kind fallback: predict → "What does this log?", fix → "Fix the bug", implement → "Implement the behavior", compare → "Which is better?". One heading-policy function; no component decides cueing on its own.

**D10. Misconceptions.** Checkpoint items only in this phase. Matcher varies by kind (predict: wrong-output match; compare: wrong side; fix/implement: failing-test pattern). Ambiguous evidence → "Possible issue:" phrasing, never diagnostic certainty. Recurrence delivered via existing `practiceRun` machinery.

**D11. Home redesign.** Evolve, don't rewrite. Track-first cards + focus-track syllabus; track pages own detailed concept lists; preserve full direct navigation and search. **Randall gate:** screenshots posted on the PR for approval before merge.

**D12. Catch-up sessions.** Bounded options 5 / 10 / All due. Suppress new instruction when the overdue queue exceeds 2× the selected session size. Never discard due items; FSRS data untouched.

**D13. Streak.** Due-day streak exactly as specified in §12: a streak day exists only when something is due; nothing-due days cannot break it. Migrate by carrying current streak values forward — no resets.

**D14. CSS slate — SIGNED OFF (Randall, 2026-08-08).** Seven concepts + checkpoint: cascade, box model, normal flow/formatting contexts, flex, grid, stacking, custom properties, checkpoint. Normal flow stays; the six-concept convention is dead.

**D15. A11y slate — SIGNED OFF (Randall, 2026-08-08).** Semantic-HTML-first sequence: accessible naming, labels, native controls, headings/landmarks/structure, keyboard/focus, state semantics, bounded live regions, auditing. The harness asserts only what it can truthfully test — DOM attributes, focus movement, tree state, event behavior. No screen-reader-announcement claims.

**D16. Section checkpoints.** React pilot only: State fundamentals (batching/state + refs/storage), Effects and closures (stale closures + dependencies), Lifecycle and identity (cleanup + memoization/identity). At least two cumulative items each, `assesses` carried. Evaluate UX with Randall before any other track. `sectionProgress(trackId, sectionIndex)` shared selector returning `{ learned, durable, total }`; one durability definition everywhere.

**D17. Compare-after-failure.** After grading, failed compare items must show the expert explanation. Never before grading.

## I.5 Randall-only gates

1. Course-first home PR: screenshot approval before merge.
2. React section-checkpoint pilot: UX verdict before replicating to other tracks.
3. Reopening any ledger decision.
4. Payments, domains, npm org, trademark, external accounts — out of engineering scope.

Everything else is autonomous.

## I.6 Remaining PR sequence

**Wave 1 — eliminate contradictions (small, immediate) — DONE:**

- PR a `fix/skill-map-focus-recommendation` — D1 — **DONE (#41)**
- PR b `chore/remove-duration-claims` — D2 — **DONE (#42)**
- PR c `chore/update-post-review-plan` — commit this file, mark old plans historical (I.3) — **DONE (#43)**

**Wave 2 — section-checkpoint pilot — DONE (shipped; verdict outstanding):**

- PR d `content/react-section-checkpoints` — D16 — **DONE (#44)**. Rollout to other tracks stays blocked on Randall's UX verdict.

**Wave 3 — retention-native UX (§7–9; D7–D10):**

- PR e cold-diagnostic design doc (records D7) — **DONE (#45)**, `docs/cold-diagnostics.md`
- PR f `feat/challenge-first-diagnostics` — **DONE (#46)**
- PR g `feat/progressive-cue-removal` (D8, D9) — **DONE (#47)**
- PR h `feat/misconception-metadata` + `feat/checkpoint-remediation` (D10) — **DONE (#48)**

**Wave 4 — scale UX before scale content (§10–12; D11–D13):**

- PR i `feat/course-first-home` (Randall gate)
- PR j `feat/bounded-review-sessions`
- PR k `feat/due-day-streak`

**Wave 5 — reconciliation, then Phase C:**

- PR l `docs/reconcile-phase-c-curriculum` — slates decided (D14/D15); remaining: track/concept/objective IDs, checkpoint contract per §19, historical markers. Only after this PR does Phase C content begin.
- Tracks in order: DOM → CSS → semantic HTML/a11y → motion → TypeScript deepening. Every track arrives under the new assessment contract.

**BACKLOG (no PR numbers until Waves 1–5 land):** messier challenges (§21.1), cross-track capstones (§21.2), compare-pane audit (§21.3 — decided by D17, implement opportunistically), gamification (§22), metrics shaping (§23), topic canonicalization (§14), learner-facing memory-metric cleanup (§13).

---

# PART II — FULL CHECKLIST (AMENDED)

## Purpose

This is the implementation handoff for the next development model working on CodeRetain. The goal is not merely to add more curriculum; it is to finish the instructional architecture underneath the existing curriculum so CodeRetain becomes a genuinely rigorous retention and mastery system.

Strong existing foundations: executable coding challenges, real React and Vue runtimes, real TypeScript compilation, a real DOM runtime, calibrated stubs and solutions, prediction/fixing/implementation/comparison tasks, FSRS-based scheduling, track/course structure, prerequisite graphs, orientations, focus-track support, rotating practice variants, track sections, cumulative checkpoints with full-track gating, objective IDs with `assesses` coverage, skill-map and retention visualization, strong testing discipline.

The remaining pedagogical chain to complete: cumulative retrieval at section level → transfer → diagnosis → targeted remediation. Improve that chain before aggressively expanding tracks.

## 0. Current repo state — SUPERSEDED by Part I.2

Read Part I.2. Before touching code: inspect current `main` and recent history, read `AGENTS.md`, `docs/curriculum-roadmap.md`, `docs/course-structure-spec.md`, `docs/decisions.md`, the generated counts, `src/content/meta.test.ts`, session/store tests, browser E2E tests, and any untracked `phase-c-*` specs. Verify Part I.2's claims against source before acting; never reimplement merged work.

## 1. Non-negotiable development rules — ACTIVE

Follow all repository contribution rules. At minimum: never work directly on `main`; one coherent task per branch; a PR for every task; required branch prefixes; complete validation gate before a branch is done; browser E2E whenever scheduler behavior, persistence, navigation, or user-facing workflow changes; sandbox calibration tests for curriculum changes; never modify challenge content without preserving the calibration contract.

Every challenge must continue to satisfy: starter/stub fails at least one meaningful test; expert solution passes all tests; prediction expected output matches real execution; hints do not simply reveal the solution; debrief accurately describes the mechanism tested; framework exercises execute on the real framework runtime where the course claims they do.

Do not weaken tests to make new curriculum pass. Fix the curriculum or implementation instead.

## 2. First priority: fix current integration regressions — DONE (Wave 1)

### 2.1 Fix Skill Map recommendation drift — DONE (PR a, #41)

`SkillMapDrawer.tsx` (lines 6, 24, 151) calls the engine primitive `recommendedNext(concepts, s.mem)` directly, bypassing focus-track state. Two surfaces can disagree: learner focuses Vue, Today's Session recommends Vue, Skill Map recommends JavaScript. That violates the application-level recommendation contract.

Implementation per D1: `store.recommendedNext()` (already exists, `store.ts:605`) becomes the single application-level source of truth; all UI surfaces consume it; the store owns threading `focusTrackId`; the engine remains policy implementation; UI never reconstructs scheduler arguments.

Tests: fresh profile → focus Vue → Today's Session and Skill Map identify the same next concept; also test clearing focus.

Acceptance: one source of truth for "recommended next"; no component can bypass focus-track scheduling.

### 2.2 Remove remaining unsupported duration claims — DONE (PR b, #42)

Known live: `HomeView.tsx:13`, `README.md:4`. Search variants: `two-minute`, `2 minute`, `2-minute`, `≈ 2 min`, `2 min`, `two minute`. Inspect at least HomeView, router metadata, README, public-facing landing/product copy, stale docs likely to be reused as marketing.

Replacements per D2: "short refresher", "focused refresher", "compact lesson", "quick concept refresher". Do not replace one fabricated precise duration with another.

Acceptance: no production UI or current public copy promises a specific lesson duration without instrumentation. Clearly-historical docs may retain old wording.

### 2.3 Update the implementation handoff itself — DONE (PR c, #43)

Commit this document as `docs/post-review-implementation-plan.md`. Mark `docs/runtime-completion-plan.md` HISTORICAL (items A and B DONE, item C superseded here). Locate and retire `coderetain-opus-handoff-plan.md` if it exists. Use explicit status markers: DONE / NEXT / BLOCKED / SUPERSEDED / BACKLOG.

`coderetain-opus-handoff-plan.md` does not exist — searched the machine, not just the repo. Nothing to retire.

## 3. Editorial deduplication — DONE (#32, #33)

Orientation/model/first-paragraph dedup and the interleaving-claim rewrite are merged for all four tracks. The role division below remains the authoring standard for ALL future content, including Phase C:

- Orientation answers: why should I care; what problem am I learning to recognize.
- Terms: vocabulary needed before the explanation.
- Mental model: the compact idea that should remain in memory.
- Body paragraph 1: deepens, demonstrates, qualifies, complicates, or connects — never restates the model.

Interleaving claims stay mechanism-focused (mixed practice removes the label that tells you what kind of problem you're solving; identifying the mechanism becomes part of the task, like debugging unfamiliar code) — not vague "feels worse, transfers better" slogans.

## 4. Machine-addressable track outcomes — DONE (#34)

`TrackObjective { id, text }` replaced `outcomes: string[]`; items carry `assesses?: string[]`; structure tests enforce: unique IDs, track-namespace membership, every `assesses` entry resolves, no cross-track assessment, every checkpoint item assesses ≥1 objective. ID rules (permanent): stable, display-text-independent, unique curriculum-wide, track-prefixed, boring slugs, no positional encoding. These rules bind all new tracks.

## 5. Track checkpoints as real cumulative assessment — DONE (#35–39)

All four track checkpoints now gate on every non-checkpoint concept in their track and carry expanded cumulative pools (6 items/track), with `assesses` coverage of all track objectives, mechanism names removed from titles, and mix bands re-tightened around the new distribution (migration list deleted).

Standing requirements for any future checkpoint item: failing starter, passing expert solution, real runtime execution, useful hints, accurate debrief, appropriate objective IDs, no answer leakage from title, no mechanism label that trivializes retrieval, integrates ≥2 mechanisms where reasonable. Six excellent items beat ten repetitive ones (D5). React checkpoints must keep covering storage choice (local variable vs state vs ref vs derived vs memoized vs effect) and meaningful memoization.

## 6. Section checkpoints — schema DONE (#40), React pilot DONE (#44), rollout BLOCKED on Randall

Hierarchy: lesson challenge → section checkpoint → track checkpoint.

Schema (merged): `sectionCheckpoint?: true`, distinct from `checkpoint: true` (which remains the final track checkpoint).

Structural rules: appears last in its section; prerequisites = every other concept in that section; ≥2 cumulative items; carries `assesses`; optional during rollout; never replaces the final track checkpoint.

**React pilot only** (D16): State fundamentals (batching/state + refs/storage), Effects and closures (stale closures + dependencies), Lifecycle and identity (cleanup + memoization/identity). Ship, inspect UX with Randall, then decide on rollout.

Section progress: `sectionProgress(trackId, sectionIndex)` → `{ learned, durable, total }`, displayed like "2/2 learned · 1/2 durable". Shared selector; one durability definition everywhere (D8's module).

## 7. Challenge-first diagnostics — design DONE (#45), implementation NEXT (PR f)

CodeRetain is a retention product. For someone who has seen a concept before, the ideal first interaction is "can you still do this?", not "read this explanation first" — reading first contaminates the measurement.

First-contact choice for an unstarted concept: "Refresh first" / "Test what I remember" (or equivalent concise wording).

Cold attempt semantics: challenge shown without the lesson; no conceptual cueing beyond what the assessment requires; same real grader/runtime; records hint usage; routes on outcome.

Pass/fail semantics, FSRS seeding, and hint policy are **decided** — see D7. PR e records D7 as the design doc; PR f implements. The ideal sequence: retrieve → expose gap → learn what failed → retrieve again → schedule.

## 8. Progressive cue removal — DONE (#47)

As memory stabilizes, assessments give fewer clues about which mechanism is tested.

Tiers per D8 (centralized): learning / holding / durable.

Cue levels:

- Learning: concept title, lesson position, descriptive item title, kind label ("03 · Dependency arrays & Object.is / Fix the object dependency").
- Holding: reduced cues ("React review · 2/5 / Fix the unnecessary requests").
- Durable: concept identity hidden until debrief ("Fix the unnecessary requests" → after submission: "This tested referential identity and effect dependencies.").

Blind titles per D9: `blindTitle?: string` with generic-by-kind fallback. One heading-policy function; one item-title selection function; no component-level cueing decisions.

Acceptance: stability determines cue level; durable reviews can be truly blind; mechanism revealed after the attempt; no hidden cue in heading, title, kind label, filename, or intro prose.

## 9. Misconception-aware remediation — DONE (#48)

FSRS answers when to review, not why the learner is wrong. Add misconception metadata per D10:

```
misconceptions?: Array<{ id: string; match: <kind-specific>; note: string }>
```

Evidence by kind — predict: specific wrong output; compare: wrong side; fix/implement: specific failing test/pattern. Checkpoint items only in this phase (highest signal: cumulative, less cued).

Learner-facing: on a matched miss, name the misconception ("This looks like the 'effects automatically see the latest render' misconception.") plus a concise correction — not just "Incorrect."

Recurrence: track misconception IDs across attempts; on recurrence surface in the mistake log, increment count, offer targeted practice via `practiceRun` selecting an item that attacks that misconception.

Do not overdiagnose: strong evidence only; ambiguous → "Possible issue:" phrasing (D10).

## 10. Course-first home — NEXT (Wave 4, PR i, Randall gate)

The current concept-card home survives ~27 concepts, not the doubled curriculum after Phase C. Evolve per D11 (no rewrite):

- Track-first cards: "React — 4/7 introduced · 2 durable · 1 due — Continue / Review due / Open track".
- Focus-track syllabus below the summary; track pages own detailed concept lists; never dump every concept from every course on home.
- First-run: "What do you want to retain?" → track selection → "Refresh first / Test what I remember" once diagnostics exist.
- Preserve power-user navigation: browse all tracks, open any available concept, search topics, change focus.

## 11. Bounded catch-up sessions — NEXT (Wave 4, PR j)

Retention products must assume users disappear. Returning after three weeks must not produce a punishment session. Per D12: bounded options (5 / 10 / All due); clearly communicate remaining reviews; never silently discard due work; preserve FSRS data; prioritize the most important overdue items sensibly; suppress new instruction when the overdue queue exceeds 2× the selected session size.

## 12. Due-day streak — NEXT (Wave 4, PR k)

A daily streak conflicts with spaced repetition (the product correctly says "nothing due means it's working"). Per D13: a streak day exists only when something is due; the learner maintains it by completing the required minimum on due days; nothing-due days cannot break it. Migrate existing streaks forward, no resets. Never encourage unnecessary practice to preserve a number.

## 13. Learner-facing memory metrics — BACKLOG

Skill Map: stability-in-days is interpretable; raw FSRS difficulty is not ("Difficulty: 7.2" reads as "I am bad at React"). Default UI should prefer learning/holding/durable, next review, stability, and meaningfully defined confidence. Move raw FSRS internals to an advanced/details view.

## 14. Topic canonicalization — BACKLOG

The topic index allows near-duplicates (closure/closures, binding/bindings, call-site/call-sites, event loop/event-loop, tdz/temporal dead zone). Create canonical topic IDs with aliases:

```
{ id: 'closure', label: 'Closures', aliases: ['closures'] }
```

Goals: no duplicate topic pages for singular/plural, predictable URLs, readable labels, searchable aliases, pedagogically accurate terminology. Never use raw lowercased display strings as long-term identity.

## 15. Before implementing new Phase C tracks — BLOCKED on PR l

The untracked Phase C specs were authored against the old assessment architecture. Do not implement them as written until reconciled with: TrackObjective IDs, `assesses`, full checkpoint prerequisites, expanded checkpoint pools, section-checkpoint policy, and the canonical roadmap. Otherwise every new track immediately needs retrofit work.

## 16. Curriculum authority — PARTIALLY DONE (#31), remainder in PR l

`docs/curriculum-roadmap.md` is the one canonical answer to "what concepts are in each planned track" (#31). PR l reconciles the Phase C specs into it and marks historical proposals historical. Never allow roadmap, implementation spec, and TODO to disagree.

## 17. CSS curriculum — DECIDED (D14, signed off)

Seven concepts + checkpoint: cascade, box model, **normal flow / formatting contexts**, flex, grid, stacking, custom properties, checkpoint. Rationale stands: flexbox and grid are easier to understand when learners understand the layout system they replace; the track must support reasoning about normal block flow, containing blocks, margin behavior, formatting contexts, why elements occupy space, and when flex/grid changes the layout algorithm. Curriculum size follows conceptual integrity, not track-size symmetry.

## 18. Accessibility curriculum — DECIDED (D15, signed off)

Semantic HTML first: use the native element whose semantics and behavior you want before rebuilding it with ARIA. Sequence: accessible naming, labels, native controls, headings/landmarks/document structure, keyboard/focus behavior, state semantics, bounded live regions, accessibility auditing.

Runtime honesty boundary: the harness verifies DOM attributes, focus movement, tree state, event behavior. It never claims "a screen reader announced X" without an actual AT integration. Keep these boundaries in the spec and the debriefs.

## 19. Phase C checkpoint contracts — NEXT (inside PR l)

Before authoring DOM/CSS/a11y content, update their specs so every new track ships with: prerequisites = every non-checkpoint concept; 6–8 cumulative items; each item integrating ≥2 concepts where reasonable; every item carrying `assesses`; union of `assesses` covering every track objective; mechanism names out of cumulative titles; calibrated starter and solution; real runtime; full hint ladder; accurate debrief. New tracks arrive under the stronger system — never as instant technical debt.

## 20. Documentation consistency pass — NEXT (rolling; final sweep after Wave 5)

Audit README, TODO, curriculum roadmap, course-structure spec, runtime plan, AGENTS, generated-counts docs, landing/product metadata, Phase C specs. Known drift classes: old item counts, old predict percentages, old variant counts, DOM runtime described as unbuilt, surviving SM-2 references, unsupported duration claims, disagreeing future-track slates. Where docs expose curriculum counts, generate the values (as `counts.generated.md` already does) instead of hand-maintaining duplicates.

## 21. Later high-value content work — BACKLOG

**21.1 Messier challenges.** Exercises resembling real code: extra irrelevant variables, misleading helper names, multiple plausible causes, partially correct implementations, unnecessary abstraction, state spread across locations. Learners must identify the relevant mechanism.

**21.2 Cross-track capstones** (after per-track cumulative assessment is strong): React+TS (stale state + unsafe external data), Vue+TS (reactive destructuring + union narrowing), JS+React (closure behavior inside async effect logic), DOM+a11y (custom widget behavior + focus semantics).

**21.3 Compare items after failure — DECIDED (D17).** After grading, failure must not prevent instruction: show why one implementation is better, what invariant matters, what subtle difference was missed. Never reveal before grading. Verify ComparePane behavior; fix if it hides the expert explanation on failure.

## 22. Gamification principles — BACKLOG

Reward what the system values: outcome progress ("3/4 track outcomes demonstrated"), durable section progress, blind-mastery badge (success on low-cue cumulative review), recovery metric ("2 weak concepts recovered this week"), misconception-resolved ("stale-closure misconception hasn't recurred in 4 reviews"), due-day streak, capstone milestones. Avoid rewarding lesson-clicking, app-open time, unnecessary daily activity, repeating mastered content, or raw volume disconnected from retention. No generic XP inflation.

## 23. Product metrics to prepare for — BACKLOG

Shape events/data now; build the platform later. Learning quality: first-attempt pass rate, pass rate by item/concept, hint usage, retries before pass, time to independent pass. Retention: scheduled review success, stability growth, lapse frequency, success after long intervals. Transfer: checkpoint vs lesson-item performance, blind-title vs labeled performance, capstone performance. Content calibration: unexpectedly easy/hard items, starter accidentally passes, disproportionate hint dependence, wrong answers not matching intended misconceptions. Product health: overdue queue size, catch-up completion, track abandonment, return rate after lapse, focus-track changes. Do not optimize difficulty purely for pass rate — some cumulative items should be hard.

## 24. Testing matrix per class of change — ACTIVE

**Scheduler/memory behavior:** unit + store + persistence + multitab tests, complete E2E suite, multiple student histories.

**New curriculum item:** content metadata tests, sandbox selftest, runtime-specific tests, relevant browser E2E, generated counts; manually inspect starter, solution, hints, debrief, title cueing, objectives assessed.

**New track:** TrackMeta, audience, assumptions, outcomes with IDs, orientation per concept, valid sections, valid prerequisite ordering, startHere correctness, runtime IDs, full final-checkpoint gating, checkpoint objective coverage, checkpoint item minimum, generated-count compliance, topic index coverage, E2E navigation, production build.

**Copy change affecting user flow:** search browser specs, run E2E. Never assume "copy-only" is harmless when tests or affordances depend on visible wording.

## 25. PR sequence — SUPERSEDED by Part I.6

The original Wave A–H numbering predates ~20 merged PRs. Use I.6 (Waves 1–5 + backlog).

## 26. Definition of done for a track — ACTIVE

A track is not done because every lesson exists. A track is done when:

**Instruction:** every concept has a reason-to-care orientation; vocabulary introduced before use; memorable but technically sound mental model; explanations deepen rather than repeat; executable challenges; progressive hints; debriefs that teach.

**Structure:** valid prerequisites preceding dependents; sections cover the curriculum exactly once; valid startHere; coherent section ordering; final checkpoint last.

**Assessment:** final checkpoint depends on every instructional concept; sufficient cumulative variation; every track objective assessed; cumulative titles don't reveal mechanisms; calibration tests pass.

**Retention:** FSRS scheduling works; manual practice doesn't corrupt scheduling; diagnostic path works if enabled; review cue level follows policy.

**UX:** track page communicates audience, outcomes, assumptions; understandable progress and due state; learner can continue without choosing among dozens of cards.

**Integrity:** build, unit tests, E2E, sandbox selftest all pass; generated counts current; docs agree with code.

## 27. Definition of best-of-best — ACTIVE

1. The learner knows why a concept matters before terminology becomes dense.
2. The learner must generate answers, not merely recognize them.
3. Challenges execute against real language/framework behavior.
4. The application can prove which stated outcomes are assessed.
5. Final checkpoints require the entire track, not an arbitrary subset.
6. Cumulative tasks combine mechanisms and remove lesson labels.
7. Strong learners can test out of refreshers.
8. Weakness changes what practice they receive.
9. Repeated misconceptions receive targeted remediation.
10. Review scheduling follows memory, not an arbitrary daily cadence.
11. Gamification rewards durable knowledge, not screen time.
12. The app remains usable when the curriculum doubles or triples.
13. New content cannot silently violate pedagogical contracts because tests enforce them.
14. Documentation and product copy accurately describe what the software does.
15. Completing a track demonstrates integrated competence, not lesson attendance.

## 28. Important things not to do — ACTIVE

Do not: add many new tracks before Waves 1–5 land; force every track to the same concept count; make curriculum choices to satisfy a percentage counter; expose mechanism names in mature cumulative review; use ARIA as a replacement for semantic HTML; claim AT behavior the runtime cannot test; add generic XP as the primary motivator; reward arbitrary daily attendance; let components call scheduler primitives directly; hand-maintain duplicate curriculum counts that can be generated; assume all wrong answers identify a unique misconception; overuse rereading when retrieval is possible; introduce another authoritative plan without retiring this one; weaken calibration or metadata tests to land content faster; create new tracks under the old three-item checkpoint architecture.

## 29. Final implementation principle

Every piece of content should support a measurable retrieval or transfer outcome, and every stated outcome should eventually be supported by evidence from assessment. The strongest parts of CodeRetain already embody this. Make it structural rather than aspirational. Finish the mastery system first; then scale the curriculum.
