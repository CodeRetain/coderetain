# CodeRetain Audience Expansion Plan

**Version:** 1
**Date:** 2026-08-12
**Status:** AUTHORITATIVE. Supersedes `docs/post-review-implementation-plan.md`,
which is executed through Wave 4 and retired. Its decision ledger D1–D17 stays
binding except as amended here (E5 closes D16's gate, E6 amends D17), and the
standing sections named in §7 below remain active standards. One authoritative
plan at a time: introducing another means explicitly retiring this one.

Status markers: **DONE**, **IN FLIGHT**, **NEXT**, **PARKED**, **GATED**.

---

## 1. The direction

CodeRetain broadens from "returning developers refreshing what they once knew"
to **programmers learning a new language or framework**. True programming
beginners are explicitly unsupported for now. There is one curriculum with
different entry paths — never separate "beginner" and "review" courses.

| Audience                              | Entry path                                               |
| ------------------------------------- | -------------------------------------------------------- |
| Returning developer                   | Cold diagnostic → skip known material → spaced review    |
| Programmer new to the technology      | Guided foundations → application → delayed review        |
| Programming student with fundamentals | Prerequisite check → bridge lessons → guided foundations |
| Complete beginner                     | Explicitly unsupported for now                           |

The differentiator stays retention. The product is not competing on
introductory videos or encyclopedic docs; it combines accelerated instruction
for programmers, real runtime practice, diagnostic placement,
misconception-specific remediation, cumulative transfer, and long-term
retention. Positioning to carry into copy (E14):

> **Learn it. Practice it. Keep it.**
> Guided frontend courses for programmers — plus adaptive review that keeps
> the knowledge available when you need it.

## 2. Ground truth (2026-08-12, main @ c9988a7)

The retired plan's Waves 1–4 are merged and were re-verified against source,
not just the plan's own markers: recommendation source of truth (#41),
duration claims removed (#42), plan supersession (#43), React section
checkpoints (#44), cold diagnostics design + implementation (#45, #46,
`docs/cold-diagnostics.md`), progressive cue removal (#47), misconception
metadata (#48), due-day streak (#54), bounded catch-up sessions (#55),
course-first home (#56). Current scale: 30 concepts, 152 graded items —
`docs/counts.generated.md` is generated and outranks any hand-written number.

Why this plan's timing works: Wave 3 built exactly the substrate the expansion
needs, so the expansion generalizes machinery rather than rebuilding it.

- The **Test path** already exists at concept level: "Refresh first / Test
  what I remember", hint-tracked cold attempts, outcome-based FSRS seeding
  (D7; `src/state/store.ts` `startCold`/`chooseRefresh`).
- **Delayed unlabeled transfer** is the durable cue tier with blind titles
  (D9; `src/engine/tiers.ts`, `challengeCue` in `src/content/concepts.ts`).
- **Remediation routing** exists: misconception matching with targeted
  practice via `practiceRun` (D10; `src/engine/misconceptions.ts`).
- **Sections, `sectionProgress`, and section checkpoints** exist (D16, React
  pilot #44) and are where foundations sections slot in.
- The `dom` runtime shipped (#20) with no content;
  `e2e/dom-calibration.spec.ts` self-skips until the first dom concept — which
  this plan makes the js bridge's browser lessons, not the dom track.

**IN FLIGHT** as this plan lands, all from the retired plan's remainder:
`fix/compare-reveal-on-fail` (E6), `chore/marketing-count-drift`,
`fix/lapse-difficulty-leak` (learner-facing FSRS difficulty leak in the lapse
outcome), `feat/topic-canonicalization` (canonical topic ids with aliases,
before content doubles).

## 3. Decision ledger — E series (CLOSED except where marked)

**E1. Audience expansion adopted** (Randall, 2026-08-12). As §1. One
curriculum, multiple entry paths.

**E2. Entry modes.** On track selection ask "How familiar are you with this
technology?" — **New to it** (Learn: teach me from the foundations), **Seen it
before** (Refresh: focused refresher), **Use it already** (Test: test what I
know) — then verify the answer with a short diagnostic rather than trusting
self-report. All three paths converge on the same mechanics, checkpoints, and
FSRS review.

**E3. Placement writes no memory state.** A placement answer may unlock
skipping instruction; it never creates FSRS state or a review interval. Memory
state is created only by real graded challenges — the Test path's cold
challenges are real items, so strong learners build state naturally. A guided
completion counts as introduced ("learned"), never retained; retention
requires later independent success. D7's seeding (Easy on a clean cold pass,
Good with hints) applies to full cold challenges only, not placement
questions.

**E4. Two-axis diagnostic.** Measure general programming competence and
technology-specific knowledge separately, with 6–10 short runnable questions —
someone from Python or Java likely has variables, functions, collections, and
errors, but not closures-as-taught-here, coercion, promise scheduling, React's
render model, or structural typing. The result recommends a path plus named
bridge lessons ("Your fundamentals look strong. Before React: closures, array
transformations, object identity, asynchronous code."), phrased as a
recommendation, not a gate.

**E5. Section checkpoints are standard** (closes the D16 Randall gate,
2026-08-12). Every section ships one: at least two cumulative items,
prerequisites = every other concept in the section, `assesses` carried. New
sections arrive with theirs; the existing js/vue/ts sections get theirs as
retrofit riding with each track's expansion branch, not as a standalone sweep.

**E6. D17 amended** (2026-08-12): after a graded failed compare, the expert
read is shown AND the serving locks; an empty submit remains a non-attempt
(no reveal, no lock). **IN FLIGHT.**

**E7. First-exposure lesson structure.** The Learn path uses ten stages: why
this matters (a realistic bug or task) → prerequisite reminder → mental model
(one predictive rule) → vocabulary and syntax (only the unfamiliar pieces) →
worked example with predict-before-reveal → guided modification → faded
example → independent implementation → expert debrief → delayed unlabeled
transfer in a later session. The Refresh path shows the mental model and goes
straight to independent practice. The Test path starts at delayed transfer.
Stage 10 is the existing durable-tier blind review; stages 5, 8, and 9 map to
existing item kinds and debriefs. Genuinely new machinery is limited to
prerequisite reminders, guided modification, and faded scaffolding.

**E8. `dependsOn`.** Items may carry `dependsOn: string[]` of objective ids.
Unlike `assesses` it may cross tracks — a React effects item depending on
`js.closures.capture` is its purpose — so it gets its own structure tests
(every entry resolves; cross-track allowed) rather than inheriting the
no-cross-track rule. It powers prerequisite remediation: when a failure's
evidence matches a dependency gap rather than the assessed objective, name the
distinction and prescribe the smallest useful lesson ("This appears to be a
closure gap rather than an Effect gap. Review 'Render snapshots and
closures', then return here."). Evidence discipline is D10's: strong evidence
names the gap; ambiguous evidence says "Possible issue:".

**E9. Section projects.** One recurring project per track — the support-ticket
application: js loads, transforms, validates, and displays tickets; react
builds the interface with components and state; vue meets the same
requirements on its reactivity model; ts models and validates the API
boundary. Each section adds one capability as a short browser-graded slice —
never one enormous end-of-course project. Grade both whether the output works
and whether the learner used the appropriate mechanism; a React solution that
duplicates derived state renders correctly and still gets architectural
feedback.

**E10. Fast path preserved.** Every lesson offers: test out, read the
explanation, open prerequisite, practice another variant. A clean cold pass
bypasses the lesson; a pass after hints moves forward with weaker evidence
recorded; a cold failure recommends the relevant explanation rather than
exposing the solution. The current audience never sits through expanded
foundations.

**E11. Contrastive register for foundations.** Never explain universal
programming concepts from zero. Explain against what a programmer already
knows: "If you are coming from Java or C#, `const` prevents rebinding; it does
not make the referenced object immutable." Optional "Coming from
Python/Java/C#" cards may widen the audience without bloating the required
lesson.

**E12. Pilot scope.** JavaScript bridge → React foundations → React mechanics
re-gate. Prove one complete expanded-audience journey before duplicating the
architecture. Vue foundations, TypeScript foundations, and all of Phase C wait
for the pilot verdict (§6 gate). Simultaneous track expansion is explicitly
not the first experiment.

**E13. Phase C re-sequenced, not cancelled.** dom → css → html-a11y → motion →
ts deepening still follows, after the pilot. D14 (css slate) stands, signed
off 2026-08-08. The conflict between D15's eight-item a11y sign-off and
`curriculum-roadmap.md` §5's six-concept recommendation is **PARKED** — a
deliberate open decision, resolved by Randall when a11y authoring approaches.

**E14. Positioning copy** per §1 lands as its own small PR after
`chore/marketing-count-drift` merges — facts first, message second, and no
same-file conflict between the two.

**E15. Editorial overhaul before expansion** (Randall, 2026-12-12). The
shipped curriculum's prose substitutes clever phrasing for instruction, and a
review found technical claims that are wrong for the shipped runtimes
(TypeScript narrowing, Vue ref unwrapping, JavaScript argument passing,
React batching). Expansion would multiply both. `docs/EDITORIAL-STANDARD.md`
is mandatory for all learner-facing text; Wave E below rewrites the four
shipped tracks to it before any new curriculum is authored. Concept ids, item
keys, objective ids, scheduler state, and learner progress are preserved
throughout; item versions bump where a rewrite changes what a draft means.

**E16. React course rebuilt in freeCodeCamp's format** (Randall,
2026-12-13). The React track's long lessons followed by whole-component
exercises were not working. `docs/react-course-plan.md` (approved) rebuilds
the track as modules of lectures with questions, step workshops, labs,
reviews and quizzes, with the existing items kept as spaced review. React
stays on 18.3.1; each workshop step has an editable region. This supersedes
Wave E step 3 for React and Wave 4 (React foundations). The JavaScript, Vue
and TypeScript rewrites wait for module 1's pilot and are then rebuilt in the
same format. **GATED, Randall:** every module plan is approved before its
content is written.

## 4. Curriculum slates

Slate content lives in `docs/curriculum-roadmap.md` (§10 js bridge, §11 react
foundations), which remains the only authority on what concepts a track
contains. Both slates were adopted 2026-08-12 as working slates: refine
wording at authoring time, and surface material deviations (a concept the
harness cannot honestly grade, a merge or split) to Randall instead of
improvising — the same rule the roadmap already applies to Phase C.

The integration tax on expanding a shipped track is known and is planned in
the same branch, precedent `curriculum-roadmap.md` §7: the track's final
checkpoint prerequisites grow to include every new concept, objectives and
`assesses` coverage extend, and mix bands recompute (`npm run
generate:counts`).

## 5. Sequence

**Wave 1 — remainder of the retired plan: DONE** (#63–#68).

**Wave 2 — entry modes and placement (NEXT):** track-level Learn/Refresh/Test
choice (E2), the two-axis diagnostic (E4), routing with no memory writes (E3).
Build against the js track first since it is the pilot's front door.

**Wave E — editorial overhaul (E15, NEXT for content):** in order, each
step its own reviewable pull requests:

1. **DONE.** The standard, rubric, glossary, and `npm run
audit:content` (the candidate report the rewrites are measured against).
   Merged in #79 and #80, amended after the 2026-12-13 review in #83.
2. **GATED (Randall).** Reference lessons, one per track,
   fixing the verified technical errors: React batching, JavaScript closures,
   Vue refs, TypeScript narrowing. First drafts in #81; the second revision
   from the 2026-12-13 review merged in #85 with an independent rubric review
   in the PR. Bulk rewrites wait for Randall's approval of these (gate 3).
3. React (the reference track), then JavaScript, Vue, TypeScript: every
   lesson, objective, title, brief, hint, and debrief. **Superseded for
   React** by E16; **PARKED** for the other three until module 1's pilot,
   after which they are rebuilt in E16's format.
4. Track, section, and application copy; README and contributor docs.
5. Independent validation: editorial review per the rubric, learner sessions,
   and the calibration and browser suites.

Wave 2 is interface and engineering work and may continue alongside Wave E;
any learner-facing text it adds (entry-mode questions, placement items) is
written to the standard from the first draft. Waves 3 onward author new
curriculum and wait for Wave E.

**Wave 3 — JavaScript bridge section** (roadmap §10): foundations for
programmers new to JS, placed before the existing mechanics section. Lessons 9
and 10 are the first `dom`-runtime content and un-skip
`e2e/dom-calibration.spec.ts` — author them with `npm run test:e2e --
dom-calibration` per the roadmap's calibration note.

**Wave 4 — React foundations** (roadmap §11) plus the mechanics re-gate and
the react integration tax.

**Wave 5 — coherence and remediation:** section project slices for js and
react (E9); `dependsOn` schema, structure tests, and remediation surfacing
(E8). Order within the wave is flexible.

**Wave 6 — pilot validation (GATED, Randall):** see §6.

**Wave 7 — on a positive verdict:** vue foundations, ts foundations (same
model), then Phase C in roadmap order, every track under this plan's
contracts.

## 6. Randall gates

1. **Pilot validation** ends Wave 6: a programmer with real experience but no
   React places via the diagnostic, completes only the bridge lessons it
   prescribed, learns React through the guided structure, and passes unlabeled
   delayed transfer on that material a week later — while an experienced React
   developer on the same track still tests out cleanly with no added friction.
   Both halves measured, not assumed. No Wave 7 before this verdict.
2. **A11y slate resolution** (E13) before a11y authoring begins.
3. **Reference lessons** (E15, Wave E step 2) approved before bulk rewrites.
4. **React course plan and each module plan** (E16) approved before that
   module's content is written.
5. Reopening any D- or E-ledger decision.
6. Payments, domains, npm org, trademark, external accounts — out of
   engineering scope.

Everything else is autonomous under the repository rules.

## 7. Standing rules carried forward

From the retired plan, incorporated by reference and still binding: §1
(non-negotiable development rules and the calibration contract), §24 (testing
matrix per class of change), §26 (definition of done for a track), §27
(best-of-best), §28 (important things not to do), §29 (final principle).

Additions to §28's list: do not explain universal programming concepts from
zero (E11); do not let placement or self-report create memory state (E3); do
not expand vue, ts, or Phase C before the pilot verdict (E12); do not fork the
curriculum into separate beginner and review courses (E1); do not make a
guided completion look like retention — independent later success is the only
evidence of that (E3); do not author new curriculum before Wave E completes, or
treat a passing calibration suite as evidence of content quality (E15).
