# Decisions

Short notes on choices that weren't obvious, so I don't relitigate them later.

## CodeMirror from npm, not the CDN dance

The prototype loaded CM6 from esm.sh with a jsdelivr fallback and a textarea
fallback under that. With Vite bundling we just `import` it — the CDN chain was
only there because the prototype ran off a bare `file://`. Kept the textarea
fallback for the rare case CM construction throws; dropped the two CDN tiers.

## Kept the prototype's inline styles during the split

Porting ~100 inline style blocks to CSS modules in the same pass as the
decomposition would bury the actual structural change under a reformat. There's
a small `st()` helper that turns the style strings into React style objects.
Extracting the repeated token blocks to CSS modules is a later, separate pass
(see TODO).

## Store: useSyncExternalStore, not zustand

Briefly tried zustand; it's nice but it's a dependency to hold one object and a
handful of actions that already read fine as a small class + `useSyncExternalStore`.
Reverted. If the state graph grows (server sync, optimistic updates) revisit.

## Editor buffer lives outside reactive state

The CM document is pushed to the store on change but held in a plain map, not in
the reactive state object — otherwise every keystroke re-renders the whole app.
This mirrors what the prototype did (it read the CM doc live at run time).

## Dropped noUncheckedIndexedAccess

Left `strict` on but turned this one off. The content arrays (variants, results)
are indexed all over and the flag just sprinkled non-null assertions everywhere
without catching a real bug. Not worth it for a ported prototype.

## Interactive lesson blocks stay honest per track

The sandbox is bare JS, so `reveal` and `run` blocks appear only where the
snippet truly executes there _and_ is the real mechanism — closure capture,
`Object.is`, microtask timing, `typeof` quirks, runtime validators, proxy
gets. Framework-API behavior (hooks, Vue reactivity, checker verdicts) ships
as annotated `code` blocks instead, with every annotation verified at author
time against the real thing: react-dom in jsdom, the vue package, `tsc`.
The selftest enforces the executable half (reveal outputs and run blocks run
in the worker source); the annotated half is a review-time discipline.

## What rides in the initial chunk, and what doesn't

Three things were paid for on first paint that nobody had reached yet:
CodeMirror plus the lezer parsers (~415 kB minified), the PostHog client
(~227 kB), and — still there — the authored curriculum.

The first two are now dynamic imports. CM6 is funnelled through
`src/hooks/codemirror.ts` so the whole editor stack lands in one chunk;
`useCodeMirror` already built the view inside an effect, so nothing needed a
Suspense boundary or a spinner, and a failed chunk fetch degrades to the same
textarea fallback a failed constructor always had. `useWarmEditor` starts that
fetch from the two renders a challenge is one click from — a lesson, and a due
concept card — rather than on boot, so someone who reads the home page and
leaves never downloads an editor. PostHog loads on the idle callback with
events buffered until it lands, which keeps `visit` intact.

Initial chunk: 1,228 kB raw / 372 kB gzip → 587 kB / 155 kB.

The curriculum is what's left (~382 kB unminified, ~65% of the remainder) and
it stays. Home needs every concept's metadata for the cards and the due list,
so splitting by track doesn't help; splitting each concept into a summary and a
lazily-fetched body would mean reshaping the content schema, the store, and the
selftest at once. That's a content-pipeline decision, not a bundling one.

`npm run analyze` writes `dist/stats.html`. Decide with the treemap, not by
eye.

## FSRS-6 in the repo, not from npm

The scheduler is the one part of this app whose behaviour I have to be able to
defend line by line, and FSRS is about 150 lines of arithmetic. `ts-fsrs` is
excellent and I use it — as a devDependency the oracle test fuzzes our
implementation against, function by function, across the whole state space
(`src/engine/fsrs-oracle.test.ts`). `src/engine/fsrs-bundle.test.ts` asserts it
never reaches an import that ships.

This paid for itself on the first run. Mean reversion targets the _unclamped_
D₀(Easy), which with the FSRS-6 defaults is about −4.77; clamping it to 1 first
looks obviously right and shifts every difficulty update by w₇ × 5.77. That is
a ~0.006-per-review drift, invisible in any hand-picked test case and wrong
forever.

FSRS-6 rather than 5 because `ts-fsrs` ships 6 as its default — pinning to 5
would mean testing against a non-default code path indefinitely.

## What the intro pass schedules

v2 hard-coded "first review tomorrow, stability 1", reasoning that day one is
where forgetting is fastest. The reasoning is right and the number was a guess.
FSRS's fitted initial stability for a Good first exposure is ~2.3 days, so the
first review now lands on day two. Same argument, better constant.

## Grades are derived, never asked

FSRS expects Again/Hard/Good/Easy — in Anki, four buttons about how it felt. We
don't have those buttons and shouldn't: how recall felt _after_ you have seen
the answer is not evidence about recall. `src/engine/grade.ts` derives the grade
from what the session did. Three distinct sessions collapse to Again (solution
revealed, failed first attempt, hint code seen) because all three mean "could
not produce this from memory today".

The self-reported easy rating survives in exactly one place: it can promote a
clean unaided pass from Good to Easy. It can never rescue a session that needed
help, which is asserted directly rather than left to the branch order.

## The pre-fix log window is labelled, not deleted

Records written before the July 2026 review-integrity fixes can claim unassisted
first-attempt recall that never happened, and nothing in their content
distinguishes them. The log is append-only, so they cannot be corrected, and
deleting them would mean editing a history whose whole value is that it is never
edited.

So every record written by a fixed build carries `provenance: "verified"`, and
the absence of that stamp is the signal. `state/calibration` reads only stamped
records; display and export read everything. This costs whatever real reviews
happened before the cut, which is the right trade — a scheduler fitted partly on
fabricated recall would be confidently wrong for months and nobody could tell.

## Cross-tab merges take whole memory records

`mergeSnapshots` picks a side per concept rather than merging field by field.
Under FSRS stability and difficulty are derived from each other, so a per-field
merge produces a state neither tab ever held. `updatedAt` (v3) answers "which
happened last"; the v2 reps ladder stays as the fallback for records written
before the stamp.

## Head tags are generated, not hand-written

The head lived in two places that had to agree by hand: `src/lib/head.ts`
applied it at runtime, and `index.html` carried a static copy for crawlers.
They stopped agreeing. The `description` was current and the `og:` and
`twitter:` copies of the same sentence were two graded items behind it, which
nobody noticed because the test only asked whether the right string appeared
_somewhere_ in the file.

`scripts/head-lib.ts` renders the block from `metaFor`, the same function the
runtime path calls, and `index.html` carries the result between sentinels.
`src/router/routes.test.ts` compares the committed block against a fresh render
byte for byte, so drift fails the gate instead of shipping. `index.html` is in
`.prettierignore` for this reason — prettier rewraps long attribute values and
the comparison is exact.

## Prerendering is per route, and stops at the head

`scripts/prerender.ts` runs as `postbuild` and writes one directory index per
shareable route — 37 of them: home, privacy, topics, four tracks, 30 concepts.
Each is the built SPA with its own head swapped in.

Nothing is server-rendered. The body stays the empty shell React mounts into,
because everything the app would render is derived from a memory state that
lives in the reader's own localStorage. A prerendered body would be a picture
of nobody's progress, and would flash before being replaced by the real one.

The host's SPA fallback (`public/_redirects`, `vercel.json`) is untouched.
Both hosts check the filesystem before applying the rewrite, so these files win
for the paths they cover and everything else still lands on the app.

`vite preview` was the one thing that didn't behave like the hosts: it resolves
a directory index only when the URL has a trailing slash, and otherwise serves
the SPA fallback. So the browser suite would have passed against a build that
still unfurled every URL as the home page. The `prerenderedRoutes` middleware in
`vite.config.ts` closes that gap, for the same reason `previewDeployHeaders`
exists next to it: the artifact the suite runs against has to behave like the
deployed one where the feature under test lives.

## The item mix is a taxonomy of five buckets, enforced per track

Practice was 52% predict. Prediction is cheap to author and pleasant to grade,
and left alone it crowds out every other kind of retrieval — so the mix drifted
by accretion rather than by anyone deciding it should.

`src/content/meta.test.ts` holds every track inside tolerance bands. Reporting
the mix would not have helped: the previous skew was visible in the counts the
whole time. A band that fails the gate is the only version of this that
survives an authoring session in a hurry. Widen one only as a named decision
here, never to make a diff fit.

Buckets fold mechanical kinds, because the pedagogy is what is being balanced
and the pane is not it. `fix` and `debug` are both bug-hunting; `write` and
`cloze` are both producing code. And every item of a checkpoint concept counts
as `cumulative` whatever its mechanics — the point of a checkpoint item is the
set of concepts it spans, not which editor it opens.

**Amended twice.** The original target was 25/25/25/15/10 with ±5pp on the
three quarters and ±3pp on the other two. The checkpoint expansion moved it to
24/24/20/14/18 with ±4pp — five shares of every item, cumulative among them.

**Amended again, and this one is a shape change rather than a number:** the
practice bands are now shares of a track's INSTRUCTIONAL items only, and
assessment volume is a separate claim.

29% predict / 29% fix / 25% implement / 17% compare-explain, ±4pp (±3 on
compare), measured over the items that are not part of a checkpoint. Plus a
floor: at least 14% of a track's items, cumulative included, must be
cumulative.

One denominator was holding two claims. "This is how the track practises" and
"this much of the track is assessment" are independent, and folding cumulative
into the same percentages tied them together: three section-checkpoint items
arriving in React diluted all four practice shares and turned two bands red,
describing something the change had not touched. Two claims, two denominators.

There is deliberately no ceiling on the cumulative share. A checkpoint per
section is where the curriculum is going, and a percentage ceiling would fail
exactly that growth. Assessment volume is bounded structurally instead: at most
one section checkpoint per section, 6–10 items on a track checkpoint, 2–5 on a
section checkpoint. Past those a checkpoint has stopped being a checkpoint.

## How much a challenge says about itself follows one tier, defined once

A heading that names the mechanism has already done the retrieval: "Dependency
arrays & Object.is / Fix the object dependency" leaves nothing to work out but
the syntax. That is the right amount of help while a concept is being learned
and the wrong amount once it is held, so cue level follows how well it is held.

`engine/tiers` is the one definition of that: `learning` / `holding` /
`durable`, from stability and reps. It exists because the thresholds were in
four places — the durable rule inside `statusOf`, the number 21 again in the
skill map's ring, the number 21 again in the session card's prose, and no
definition of a middle tier anywhere.

Deliberately not `Status`. Status folds in overdue-ness, because it answers
"what should the learner do now": an overdue durable concept reads `fragile`,
which is right for a coloured dot and wrong for a cue level. A concept held for
a month is still held for a month on the day it comes due.

`challengeCue` in `content/concepts` is the only thing that turns a tier into
words, and it lives in content rather than in a component because it is a
decision about how much a learner is told before they answer. Learning says
everything. Holding drops the concept title and keeps the track. Durable names
neither the concept nor the item, and hands the mechanism back once the attempt
is graded — pass or fail, because that reveal is the whole exchange for hiding
it.

`blindTitle` is optional per item and falls back to a generic phrasing of the
kind ("Fix the bug", "What does this log?") rather than to the authored title.
Authored titles are written to orient someone meeting the material, so most of
them name the mechanism; falling back to one would defeat the tier it was
chosen for. What no amount of code reaches is an item's own prose — a brief
that names the mechanism defeats the policy, and that stays an authoring rule.

## Cumulative checkpoints are concepts, not a new kind of item

A checkpoint could have been a flag on individual items. Making it a concept
with `checkpoint: true` means it inherits everything concepts already have:
a lesson, a place on the map, its own memory record and scheduling, and
`meta.prerequisites` as the gate — a checkpoint is exactly a concept whose
prerequisites are the things it mixes. One per track, appended last, numbered
after the existing sequence so no shipped concept had to be renumbered.

The cost is that a checkpoint's items are graded and scheduled as one unit, so
failing the promise-ordering item lapses the whole checkpoint. That is the
intended reading — the checkpoint measures whether the mechanics hold together
under mixed retrieval, and they either do or they don't.

`sectionCheckpoint: true` is the same idea one scale down, and deliberately a
second flag rather than a value on the first: several tests key off there being
exactly one `checkpoint: true` per track, and a concept carrying both would
quietly break that count. A section checkpoint closes a section, is gated on
exactly the rest of it, and mixes only what that section taught — which is why
the track checkpoint's prerequisites now include the section checkpoints too.
You cannot reach the thing that proves the track without passing the things
that prove its sections.

The unit is chosen to be the one a learner actually finishes in a sitting. A
track checkpoint arrives once, weeks in; a section checkpoint arrives while the
two concepts it mixes are still fresh enough for the mixing to be the difficulty
rather than the recall.

## A misconception is named only when the evidence pins it

FSRS answers when to review and nothing about why the learner is wrong.
"Incorrect." is the least useful true sentence a grader can produce, and the
gap between it and "this looks like the belief that effects see the latest
render's values" is the difference between a retry and a correction.

Items may carry `misconceptions`, each one a named belief plus the evidence a
miss leaves behind: the exact wrong console output, the compare claim someone
holding it picks, or the tests that fail. Checkpoint items only for now, and
deliberately — they are cumulative and least cued, so a specific wrong answer
there is the strongest signal in the curriculum about what someone believes. On
a lesson variant the same wrong output usually means "has not read the lesson".

The rule that shapes everything else is not overdiagnosing. A wrong answer
usually means "not sure", and telling someone they hold a misconception they do
not teaches them a wrong thing about themselves. So a match is `confident` only
when the evidence is decisive — the named tests are the _only_ failures, the
exact output, the exact option — and two beliefs fitting one answer downgrades
both. Anything short of decisive says "Possible issue" rather than asserting.

Recurrence is counted from the append-only review log, not from a counter.
`ReviewRecord.misconception` carries the diagnosis of the FIRST graded answer,
because that is the recall measurement; a belief named after two more attempts
is a diagnosis of the iteration. Counting from the history means recurrence
survives cross-tab merges, import/export and pruning for free, and can never
disagree with the records it summarises. The screen shows the latest diagnosis
rather than the logged one, because narrowing is useful: a stub that fails
everything matches two beliefs and hedges, and the same suite with one bug fixed
matches one and says so.

Targeted practice reuses `practiceRun`. The answer to "you keep believing this"
is an item built to catch it, and a practice run still moves nothing in the
scheduler — a session the scheduler did not ask for must not be able to move it.

## A wrong compare answer locks the item instead of naming the right one

Compare items grade locally: the selection is a draft, checked against the
keyed option, no sandbox run. Several rules follow from the fact that the
answer is a choice among options already on screen.

An empty check is explained but is _not_ counted as an attempt — submitting
nothing is not a failed recall, and counting it would corrupt the
first-attempt measurement the scheduler runs on. Nothing unlocks or reveals
on an empty check. And a completed compare drops its selection like any other
draft, so a later rotation cannot hand the answer back.

A real check, right or wrong, is a different story from an empty one:
grading it locks the item for that serving and opens the expert explanation,
through the same `DebriefPanel` an editor item's `debrief` uses. This
originally ran only on a correct answer — a wrong check said "not it yet" and
nothing else, so the retry couldn't become reading comprehension. That held
only while a retry was still on offer. Locking the moment a real pick is
graded removes the retry instead, so revealing the answer alongside it no
longer hands anything to a second guess — there isn't one. Every other kind
gets there by staying editable until it passes; a compare item can't offer
that once the debrief has said which claim was right, so it resolves the
serving instead. Review mode already had a resolution for a graded miss —
"give up" (`store.giveUp`), visible the moment a result fails — so a locked
compare miss there uses it unchanged. Intro and practice have no fail grade
to record (`applyIntro` only ever grades a pass, and practice never touches
the schedule regardless of outcome), so a locked miss there ends the serving
the same schedule-neutral way a practice pass already does, through the new
`missedOutcome`.

## Debrief code must pass the item's own suite

A debrief presents an expert alternative to the learner's solution. If that
code does not actually work, the panel is teaching a wrong answer with more
authority than the challenge had.

So `src/sandbox/selftest.test.ts` runs every `debrief.code` against its item's
full suite and fails on any red test — the same standard the authored solution
is held to. This is not theoretical: three debriefs written for this branch
claimed to be working alternatives and were not (a React deps-array variant
that cannot compose within one event, a ref returned where a number was
expected, a scheduler harness omitted from the file). Each was replaced rather
than weakened, and two of them became better debriefs for having a named
failure to explain.

Compare items get the parallel treatment: both sides are executed, and error
presence must match the side's `throws` flag. On the `typescript` runtime that
includes failing to compile, which is what lets a compare item make "the
checker refuses this" a claim the suite verifies by compiling it.

## The dom runtime is a same-origin iframe, not a worker and not jsdom

A worker has no document, and layout is the entire point — `getComputedStyle`,
offset metrics, flex and grid resolution are what a dom exercise asserts on.
jsdom (or linkedom) in a worker would be a model again, which is the exact
thing the runtime migration exists to refuse: content calibrated against a
model while learners run against a browser is the drift this project treats as
a defect class. A sandboxed opaque-origin iframe fails differently — under an
opaque origin, `script-src 'self'` and the hashed chunk stop working. So the
harness is a same-origin iframe loading `/dom-harness-<hash>.html`, fresh per
run, removed on every exit path, its CSP carried by its own response headers —
the same precedent `/sandbox-worker.js` set. It sits off-viewport at a fixed
800×600 inside an `aria-hidden` container, not `display:none`, because a
display-none document computes no layout. Focus assertions read the iframe's
own `document.activeElement`; items must not assert on `:focus-visible`
paint, only on document focus state.

## dom termination is a loop guard, not preemption

A same-origin iframe shares the main thread. `worker.terminate()` has no
equivalent, and a parent watchdog cannot fire while a synchronous loop spins.
The guarantee is therefore three layers shipped together: a transform at
transpile time injects a deadline check into every loop body and function
preamble (`throw new RangeError("execution terminated at 4s")` once
`__crDeadline` passes — submissions and check bodies both, since either can
loop); the parent watchdog at `RUNTIME_BUDGET_MS.dom` catches async runaways
and removes the iframe; and the iframe is removed on every exit path
regardless. The honest caveat is documented where the claim is made: the
sync-loop guarantee is the transformer, not preemption, and it changes
semantics only for code that was already dead. The deadline is re-armed in
`binding.reset()`, so a tests pass budgets per check the way every other
runtime budgets per run.

## dom calibration truth lives in e2e, not a jsdom selftest

The vitest selftest cannot host the dom runtime: node has no real layout, and
grading calibration against jsdom while production grades against a browser
is the model-drift this file exists to prevent — worse for being hidden
inside the safety net itself. So `e2e/dom-calibration.spec.ts` is the
selftest for dom content: every dom-runtime concept's items run through the
real harness page on all three engines, under the same contract (stub fails,
solution passes, debrief passes, predict output matches, compare sides match
their `throws`). The vitest selftest skips `dom` with a comment naming that
file. Adapter host logic — composition, refusal, withdrawal, the loop-guard
transform — still gets ordinary vitest coverage with faked runners.

## The a11y vocabulary is axe-core and dom-accessibility-api, pinned exactly

`nameOf`/`roleOf` come from `dom-accessibility-api` and audits from
`axe-core`, both pinned to exact versions in package.json. Never a homemade
accessible-name algorithm: the AccName computation is a spec with edge cases
measured in the hundreds, and a hand-rolled version teaches whatever its bugs
are. The pin is a calibration decision, not a hygiene one — an axe or
accname upgrade can legitimately change verdicts, so upgrading either package
is a calibration event: run the dom-calibration suite and re-derive any
expected output that moved, in the same commit.

## The audience broadened before the curriculum did

2026-08-12: CodeRetain now targets programmers learning a new language or
framework, not only developers refreshing one — complete beginners stay
explicitly unsupported. One curriculum, three entry paths (Learn / Refresh /
Test), verified by short runnable placement questions that route but never
write memory state: FSRS state comes only from real graded challenges, so a
guided completion reads as introduced, never retained. The pilot is js bridge
→ react foundations → react mechanics re-gate; vue, ts, and the Phase C
tracks wait for its verdict. The full ledger is
`docs/audience-expansion-plan.md`, which retires
`docs/post-review-implementation-plan.md`.
