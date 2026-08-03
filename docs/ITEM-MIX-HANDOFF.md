# Item-mix rebalance — handoff spec

Working handoff for the agent continuing `feat/item-mix`. Infrastructure is
**committed**; content authoring, verification, and docs remain. Read
AGENTS.md first; everything there applies. Delete this file in the final
cleanup commit before merge.

## Decisions already made with Randall (do not relitigate)

1. Cumulative checkpoints are **one new map-visible concept per track**,
   `checkpoint: true`, gated by `meta.prerequisites` like any concept. Every
   item of a checkpoint counts as the `cumulative` mix bucket regardless of
   mechanical kind.
2. Rebalance is **convert + add**: 4–5 existing predicts per track become
   `compare` items (reusing their calibrated snippets as one side), plus new
   `write` items and the checkpoint concepts. Applies to **all four tracks**.
3. The target mix (25% predict / 25% fix / 25% implement / 15%
   compare-explain / 10% cumulative) is **enforced per track** by a vitest
   tolerance-band test (`src/content/meta.test.ts`), not merely reported.

## Workspace state

- Worktree: `coderetain-app/coderetain-item-mix`, branch `feat/item-mix`,
  forked from `main` @ 53c2521. All work continues HERE.
- The primary checkout (`coderetain-app/coderetain`) is on
  `feat/framework-runtimes` with **uncommitted, interleaved edits from two
  streams** in `src/types.ts`, `src/state/store.ts`,
  `src/sandbox/selftest.test.ts` (framework-runtime work + copies of the
  item-mix hunks). Do not work there; when that branch is committed, its
  author must strip the item-mix hunks or accept a duplicate-but-mergeable
  diff. Merge order doesn't matter but expect small conflicts in those three
  files plus `ResultsDock`/`ChallengeView` if both land.
- `node_modules` in the worktree is a **symlink with a sandbox-absolute
  target**. On the host (or any new session), recreate it:
  `ln -sfn ../coderetain/node_modules node_modules` — or run `npm install`.
- The Cowork sandbox **cannot run vitest/vite-node** against the host's
  node_modules (mac-arm64 rollup/esbuild binaries). `tsc` and `eslint` run
  fine there. Run the test suite on the host, or `npm i --no-save
  @rollup/rollup-linux-arm64-gnu @esbuild/linux-arm64` in a sandbox.
- A stale `.git/index.lock` appeared once (crashed git op); if git refuses to
  lock, delete the file.

## Committed so far (infrastructure, all in this worktree/branch)

| File | Change |
| --- | --- |
| `src/types.ts` | `ItemKind` + `"compare"`; `Debrief`; `EditorItem.debrief?`; `CompareSide` (`throws?`), `CompareOption`, `CompareItem` (`a`,`b`,`options`,`explain`,`tests: never[]`); `Item` union; `isEditorItem()` guard; `Concept.checkpoint?: true` |
| `src/content/parse.ts` | `D(paras, code?) → Debrief`, `O(id, text, correct?) → CompareOption` authoring helpers |
| `src/state/store.ts` | `draftFor` returns `""` for non-editor kinds; `resetCode` guards on `isEditorItem`; `runOnce` dispatches `compare`; `gradeCompare(it)` — synchronous, selection read from the item's draft key, empty submit is explained but **not** counted as an attempt, wrong answer never names the correct option |
| `src/components/challenge/ComparePane.tsx` | two read-only side panes, native-radio option list (selection persisted via `setDraft`, restored on `[item.key, editorEpoch]`), Check answer via `store.runTests()`, locked after pass/sessionDone, renders `explain` through DebriefPanel on pass |
| `src/components/challenge/DebriefPanel.tsx` | shared post-pass panel (`data-testid="debrief"`), used for editor `debrief` and compare `explain` |
| `src/components/challenge/ChallengeView.tsx` | ComparePane branch; DebriefPanel under HintLadder when `isEditorItem(it) && it.debrief && s.passed` |
| `src/components/challenge/ResultsDock.tsx` | compare head/no-run/footer copy ("graded locally…") |
| `src/sandbox/selftest.test.ts` | compare calibration: both sides execute, error presence must equal `!!side.throws` (ts runtime: compile failure counts as error); ≥3 options, unique ids, exactly one `correct`, non-empty `explain`; editor `debrief.code` must pass the item's own suite |
| `scripts/counts-lib.ts` | `MixBucket`, `MIX_BUCKETS`, `TARGET_MIX`, `mixBucket(c, it)` (checkpoint→cumulative; predict; compare; fix+debug→fix; write+cloze→implement); `TrackCounts.mix`; mix table in `renderCountsMd` |
| `src/content/meta.test.ts` | per-track band test: predict/fix/implement 25±5pp, compare 15±3pp, cumulative 10±3pp; exactly one checkpoint per track with ≥2 prereqs |
| `src/state/store-drafts.test.ts` | two assertions rewritten via `isEditorItem` |

**Known-red on this branch until content lands** (deliberate ratchet):
`meta.test.ts` item-mix + checkpoint tests (no compare/checkpoint content
yet) and `counts.generated.test.ts` (artifacts not regenerated since
`computeCounts` gained `mix`). Everything else must stay green throughout.

## Remaining work

### 1. Content — per-track targets

Final per-track item counts (intro + variants), buckets, and shares:

| Track | Total | predict | fix | implement | compare | cumulative |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| js | 33 | 9 (27.3%) | 8 (24.2%) | 8 (24.2%) | 5 (15.2%) | 3 (9.1%) |
| react | 33 | 9 (27.3%) | 8 (24.2%) | 8 (24.2%) | 5 (15.2%) | 3 (9.1%) |
| ts | 31 | 8 (25.8%) | 8 (25.8%) | 7 (22.6%) | 5 (16.1%) | 3 (9.7%) |
| vue | 34 | 9 (26.5%) | 10 (29.4%) | 7 (20.6%) | 5 (14.7%) | 3 (8.8%) |

All inside the bands. vue fix (29.4%) and implement (20.6%) sit near band
edges — if any vue count shifts, re-run the band math before authoring more.
New totals: **26 concepts, 131 graded items**.

Deltas from current content:

- **js**: convert 4 predicts → compare; author 1 new compare; author 3 new
  `write`; add checkpoint (3 items).
- **react**: convert 5 predicts → compare; author 4 new `write`; checkpoint.
- **ts**: convert 4 predicts → compare; author 1 new compare; author 3 new
  `write`; checkpoint.
- **vue**: convert 5 predicts → compare; author 5 new `write`; checkpoint.

### 2. Predict → compare conversions

Candidates chosen so no concept loses its only predict and late-cycle
variants (v3/v4) go first:

- js: `closures.v4`, `promises.v4`, `this.v3`, `coercion.v3` (never touch `arrays.v3` — arrays' only predict)
- react: `r-stale.v4`, `r-batch.v4`, `r-deps.v3`, `r-cleanup.v3`, `r-memo.v3`
- ts: `t-union.v4`, `t-unknown.v4`, `t-exhaust.v3`, `t-structural.v3`
- vue: `v-ref.v4`, `v-computed.v4`, `v-destructure.v3`, `v-watch.v3`, `v-flush.v3`

Conversion recipe (per item):

1. Keep the `key`. **Bump `version`** (js/react/vue: add `version: 2`; ts
   items already carry `version: 2` → `version: 3`) so the old typed
   prediction moves aside as a stale draft.
2. `kind: 'compare'`, `kindLabel: 'compare & explain'`, `fileLabel:
   'read-only'`, keep/adjust `title` ("Compare: …").
3. Reuse the old predict snippet as one side; author the contrasting side —
   the same program with the mechanic's classic wrong turn (or the fix). Side
   shape: `a: { label, code, throws? }`, `b: {...}`. Labels name versions
   concretely (`version A — poller.js`). A side that throws (or, on the ts
   runtime, doesn't compile) must declare `throws: true` — the selftest
   executes both sides and fails on any mismatch. Sides should be ≤ ~20 lines.
4. `paras`: brief that frames the comparison and asks which claim holds.
5. `options: [O('a-…', "claim text", true), O(...), O(...)]` — 3–4 claims,
   **exactly one correct**, distractors must be *plausible* misreadings of
   the mechanic (the same wrong models the hints already talk about). Ids
   stable and unique within the item.
6. `explain: D([...paras], code?)` — the expert read: why the correct claim
   holds, what the tempting distractor gets wrong, one transferable rule.
7. `tests: []`, keep a 3-tier hint ladder (`H`) — Nudge / Approach /
   Solution; the Solution tier may name the correct option outright.

### 3. New `write` items (implement bucket)

Place on concepts currently light on implement items (js has 5, react 4,
ts 4, vue 2 — vue especially: `v-watch`, `v-deep`, `v-flush`, `v-ref`,
`v-destructure`). ≤1 new write per concept. Follow the existing authoring
shape exactly (see `closures.intro` in `tracks/js.ts`): `stub` that fails ≥1
test, `solution`, 4–5 `T()` tests covering behavior + independence + edge,
3-tier hints, react/vue in the plain-JS-model style those tracks already use,
ts items under the `typescript` runtime with `ts` spec where useful.

**Every new write item ships a `debrief:`** `D([...], expertCode)` — the
expert's alternative (different approach, not a reformat: e.g. reduce vs
loop, guard-clause shape, narrower type) plus 2–3 paragraphs on the
trade-off. `debrief.code` must pass the item's suite verbatim — the selftest
enforces this. Optionally add debriefs to a few existing intros; same rule.

### 4. Checkpoint concepts (one per track)

Appended last in each track's array. Global `num` continues the existing
sequence: js `'24'`, react `'25'`, vue `'26'`, ts `'27'` (js 01–06,
react 07–12, vue 13–18, ts 19–23 today; do NOT renumber existing concepts).

Template:

```ts
{
  id: 'js-checkpoint',            // react-checkpoint / vue-checkpoint / ts-checkpoint
  num: '24', track: 'js',
  title: 'Checkpoint: six mechanics, one file',
  short: 'Mixed retrieval across the track',
  checkpoint: true,
  meta: {
    prerequisites: ['closures', 'promises', 'this'],   // 2–4 in-track ids, the ones the items actually span
    objectives: [...], difficulty: 'advanced',
    runtime: 'worker-js',                              // ts track: 'typescript'
    tags: ['checkpoint', ...],
  },
  lessonTitle: '…',
  lessonBody: L([...]),   // SHORT: what a checkpoint is, why mixed retrieval
                          // beats blocked review, no new material; any
                          // reveal/run block is selftest-calibrated
  example: '…',           // small runnable snippet spanning two concepts
  intro: { … kind: 'fix', kindLabel: 'checkpoint · fix the bug', … , debrief: D([...], code) },
  variants: [
    { … kind: 'write',   kindLabel: 'checkpoint · implement', …, debrief: D([...], code) },
    { … kind: 'predict', kindLabel: 'checkpoint · predict output', … },
  ],
}
```

Item keys `js-checkpoint.intro`, `js-checkpoint.v1`, `js-checkpoint.v2`.
Each item must genuinely span ≥2 of the named prerequisites (e.g. js intro:
a debounced counter factory that loses `this` and closes over a stale value —
closures + this; the predict: promise ordering through a `var` loop —
promises + tdz). Mechanical kinds stay honest; the bucket comes from
`checkpoint: true`.

### 5. Regeneration + hand-written count prose

After content: `npm run generate:counts` (also runs on prebuild). Then update
the prose the counts test asserts on: README.md must contain the literal new
`"131 graded items"` and `"26 concepts"`, `docs/SANDBOX.md` the items
phrase; index.html is regenerated by the script. Consider updating the four
`TRACKS` blurbs in `src/content/concepts.ts` (js says "Six mechanics…";
checkpoints make it 7 concepts) — blurbs are hand-written and NOT asserted,
so this is copy taste, not a test failure.

### 6. New tests to write

- `src/state/store-compare.test.ts` (mirror the harness in
  `store-drafts.test.ts` / other store tests — injected sandbox, fake
  storage): correct selection → `passed`, single passing result, completion
  flow ran (outcome set in practice mode); wrong selection → failing result
  whose text does **not** contain the correct option id; empty check → no
  attempt recorded (`session` untouched — assert via a subsequent correct
  first attempt still grading as first-attempt pass); completed compare drops
  the selection draft (variant cycling can't hand the answer back);
  `draftFor` on compare returns `""`; `resetCode` is a no-op on compare.
- e2e `e2e/compare.spec.ts` (3 engines): open a converted compare item in
  practice mode, assert options render; pick a wrong option → dock shows
  "not it yet" and no debrief; pick the correct one → "correct — the expert
  read is open above" and `[data-testid="debrief"]` visible; reload →
  selection restored (draft persistence).
- e2e debrief-on-pass for an editor item with a debrief (checkpoint intro is
  a good target): pass it, assert the "compare with an expert solution"
  panel appears only after the pass.
- e2e stays out of the gate/CI per repo convention, but run
  `npm run test:e2e` before the PR — this branch touches challenge UI.

### 7. Verification gate (host machine)

```bash
npx vitest run && npx tsc --noEmit && npx tsc -p e2e/tsconfig.json --noEmit && npm run lint && npm run build
npm run test:e2e
```

Selftest expectations once content lands: every compare side executes with
error presence matching `throws`; every debrief passes its suite; the
meta.test bands and the counts tests go green. Nothing may be authored that
the selftest doesn't calibrate.

### 8. Docs + TODO

- `docs/decisions.md`: entry for the mix taxonomy (buckets fold kinds;
  checkpoint-as-concept rationale; bands are the ratchet; no-reveal-on-wrong
  for compare; debrief-code-must-pass rule).
- `TODO.md`: tick the item-mix line (checkbox edits on `main` are allowed,
  but since the branch exists, tick it in the branch's final commit).
- Optional: one line in `docs/A11Y.md` for the ComparePane radio fieldset.
- Delete this handoff file.

### 9. Merge

Full gate green in the worktree → merge `feat/item-mix` into `main`
(ff ok) → delete branch → `git worktree remove` the worktree → push. If
`feat/framework-runtimes` merged first, resolve the three-file overlap
(their selftest refactor already incorporates the compare/debrief blocks —
prefer their RUNTIMES structure and keep both features' logic).
