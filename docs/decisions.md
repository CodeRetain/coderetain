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
shareable route — 29 of them: home, privacy, four tracks, 23 concepts. Each is
the built SPA with its own head swapped in.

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
