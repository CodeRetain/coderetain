# Entry modes, the test walk, and placement — Wave 2 design

Implementation design for `docs/audience-expansion-plan.md` Wave 2 (decisions
E2, E3, E4, E10). This is not a plan — the expansion plan governs — it records
how those decisions land in this codebase, the way `docs/cold-diagnostics.md`
did for D7. Grounded in a source survey on 2026-08-13 (main @ 987a5eb);
file:line references are from that commit.

## The three pieces, and their build order

1. **Track test walk** — the Test path's machinery: chain a track's cold
   challenges concept to concept from the track page.
2. **Entry-mode ask** — "How familiar are you with this technology?" on an
   untouched track's page, persisted per track (schema v7).
3. **Placement diagnostic** — 6–10 runnable questions on two axes, routing
   with no memory writes (schema v8 for the stored result).

Serialized in that order: each later branch routes into the earlier one, and
all three share `store.ts` surface where parallel branches would collide.

## 1. Track test walk

Nothing here touches FSRS. Cold challenges are real items and build real
memory state — that is E3's own line: the placement quiz is the
memory-write-free thing, the walk is not.

- **Driver, stateless.** The next walk target is recomputed from `mem` after
  every step — first concept in syllabus order with `reps === 0` and
  prerequisites met — the `reps === 0` sibling of `recommendedNext`
  (`src/engine/session.ts:41-63`). No queue array; the review walk already
  works this way (`continueTarget`, `store.ts:1373-1387`) and the walk
  inherits its statelessness.
- **Transient snapshot.** `{ trackId, total }` captured at walk start plus a
  completed counter, following the `boundedWalk` idiom (private field,
  `store.ts:1348-1360`) — never persisted, never in the schema. A reload
  mid-walk resumes the open item through the existing OpenItem path and drops
  the chain; re-entering the walk skips introduced concepts, so resumption is
  by construction, not by stored position. Same transience call PR #66 made
  for `graded`, for the same reason.
- **Chaining.** `continueTarget` today hard-stops non-review modes at
  `done`. It gains walk-aware kinds (`cold-next`, walk-done); the continue
  button's label stays derived from the target so the two cannot disagree.
- **Cold-fail ends the walk.** The existing refresher flow
  (`refreshChosen`, `store.ts:1697-1702`) takes over untouched. D7's
  contract — fail preserves the attempt, the post-refresher retrieval serves
  a rotated variant — needs zero changes; it was always concept-scoped and
  composes one concept at a time.
- **Entry affordance.** "Test what I know" on `TrackView`, shown while at
  least one eligible concept exists. The entry-mode ask (piece 2) later
  becomes the primary door; the button remains the power-user path (E10).

## 2. Entry-mode ask

- **Mount point.** `TrackView`, gated per track on
  `trackProgress(t.id).introduced === 0` (`store.ts:823-834`) — the track
  analogue of `lessonRevealed`'s `reps > 0` check that gates the
  concept-level FirstContact (`LessonView.tsx:25-77`). Same pattern one
  level up, and deliberately non-blocking: a learner who ignores it and opens
  a concept directly still gets that concept's own FirstContact.
- **Answers and routing.** New to it → the track's `startHereId` lesson
  through the normal focus-adoption path. Seen it before → the track's
  recommended next, existing behavior. Use it already → the test walk. The
  walk itself is the honest verification for "use it already" — real graded
  evidence, better than any quiz. The placement diagnostic (piece 3) verifies
  the other two answers and prescribes bridge lessons; until it ships, the
  ask routes directly and nothing pretends otherwise.
- **Persistence, schema v7.** `entryMode` as a per-track bounded record with
  a per-track stamp, following `practicedAt`'s shape (bounded `Record` keyed
  by known ids) and the `focusSetAt` stamp rationale (`persistence.ts:351-383`
  — "cleared" and "never set" must be distinguishable). Merge rule is
  per-track newer-stamp-wins, `laterShown`-style, not whole-map atomic — one
  tab placing track A must not clobber another tab's track B.
- **Import/export.** `parseEnvelope` builds its return object explicitly
  (`persistence.ts:830-840`) — new fields must be added there with defensive
  validators, or round-trip silently loses them. (Known existing asymmetry:
  export includes `openItem`, import drops it — tracked separately; do not
  copy that hole.)
- **e2e surface.** Extend `import-export.spec.ts`'s round-trip assertions
  (its local interfaces predate v6 and must grow), and add a multitab case
  for the per-track merge. `resume.spec.ts` only if the ask ever becomes
  mid-flow interruptible, which v1 avoids.

## 3. Placement diagnostic

- **Shape: a standalone registry**, `src/content/placement.ts`, not a
  virtual concept and not a new item kind. A concept outside its track's
  sections fails "sections cover the track exactly once"
  (`meta.test.ts:361-369`), and a sixth `ItemKind` would need a branch in
  every kind-switch while placement wants the existing kinds
  (predict/fix/compare are the natural short-runnable-question shapes). The
  type is a trimmed `ItemBase` plus the existing kind payloads, tagged with
  `axis: 'general' | 'technology'` and a `RuntimeId` directly — no Concept
  baggage (no orientation, lesson body, objectives, or prerequisites).
- **Never writes memory, structurally.** Grading goes through
  `runtimeFor(runtimeId).execute(...)` exactly as `runSnippet` already does
  (`store.ts:2097-2102`), bypassing `runOnce`/`trackOutcome`/`onPass`
  entirely. The code path that writes `mem` is simply never called — E3 is
  enforced by architecture, not by a flag someone must remember.
- **Out of the counts by construction.** `meta.test.ts` invariants, mix
  bands, and `counts-lib.ts` all fold over `CONCEPTS`/`TRACKS`; content that
  never enters those registries needs zero carve-outs. The only discipline is
  never registering placement questions there.
- **Calibration is additive.** A new describe block over the placement
  registry reuses the selftest's per-kind assertions (predict exact-match,
  compare well-formedness, stub-fails/solution-passes) verbatim — the
  existing selftest walks only `CONCEPTS` and does not change.
- **Scoring and recommendation.** New engine module (`engine/placement.ts`
  by analogy with `engine/misconceptions.ts`): per-axis scores → a
  recommended path plus named bridge lessons, phrased as a recommendation,
  never a gate (E4). Result persists per track (schema v8), same record +
  stamp + explicit-import treatment as v7.
- **Content scope for the pilot:** js first — general axis exercises what any
  programmer has (variables, functions, collections, errors, in plain JS
  syntax); technology axis exercises what transplants lack (closures,
  coercion, `this`, promise scheduling). 6–10 questions total, every one
  calibrated.

## What was deliberately not designed here

Guided-modification and faded-scaffolding item shapes (E7's genuinely new
machinery) belong to Wave 3's bridge authoring. Vue/ts entry content waits
for the pilot verdict (E12). The walk's dropped-chain-on-reload narrowing is
accepted v1 scope; if it turns out to matter in real use, the fix is a
persisted walk marker with its own schema entry, not a bigger transient.
