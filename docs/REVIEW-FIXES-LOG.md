# Review-fixes session notes

Working notes from the `review-fixes` branch (2026-07-22), responding to the
external review finding that the scheduler measured eventual success rather
than recall. Session notes, not reference docs — `docs/decisions.md` and the
code stay the source of truth.

## What changed

**Assistance-aware scheduling** (`src/engine/scheduler.ts`, `src/state/store.ts`)
The store measures each item session: first graded attempt (pass/fail),
attempt count, hint tier at the passing run (`none | conceptual_hint |
code_hint | solution_revealed`, derived from the existing 3-tier ladder —
last tier is always the solution), and elapsed time. `resolveReview` replaces
the bare easy/hard rating as the scheduling input:

- unassisted first-attempt pass — full growth, easy ×1.3 (unchanged model)
- conceptual hint, first-attempt pass — flat ×1.3 growth, rating capped
- hint code seen, or failed attempts first — stability holds, due tomorrow
- solution revealed — scheduled as a lapse (stability ×0.4, lapses+1, due
  tomorrow), _whatever the rating says_
- hints revealed after the passing run (curiosity) don't count against you

"Mark lapsed" now sets a `relearn` flag on the memory record. A relearn
concept returns to the normal schedule only through a corrective completion
(a pass without revealing the solution); revealing the solution keeps it in
relearn, due tomorrow again. Corrective completions commit at pass time with
no felt-rating step.

**Append-only review log** (`src/state/persistence.ts`, `coderetain-log-v1`)
One immutable record per finished review: ts, conceptId, variantId (item
key), firstAttemptResult, attempts, assistanceLevel, rating (null when none
was collected), elapsedMs, scheduledIntervalDays (the interval this review
scheduled), actualDelayDays (now − previous dueAt; chained with the previous
record's scheduled interval this reconstructs every real gap). Lives under
its own key so the wholesale snapshot writes never touch it; rides along in
export envelopes and is restored on import. This is the calibration corpus
for the future FSRS migration.

**Snapshot schema v2** — memory records may carry `relearn`; streak days are
local. v1 localStorage and v1 backup files migrate on load/import; unknown
versions are still rejected.

**Analytics** (`src/lib/analytics.ts`) — new events, enum/bucket props only,
never code/answers/hint text: `first_attempt_success`, `attempt_count`
(1/2/3/4+), `assistance_level`, `review_rating`, `lapse_corrective_completion`,
`overdue_delay` (bucketed), `review_session_completed` (fine-grained outcome
enum from `classifyReview`). Privacy page updated to match.

**Draft saving** — `setDraft` debounces a persist ~1s after the last
keystroke; `pagehide`/`visibilitychange` flush anything pending.

**Storage failure** — a save that fails after the boot probe raises
`storageError`; the footer shows a dismissible warning that re-arms only
after a successful write.

**Local-time streak** (`localDayNumber`) — day identity uses the timezone
offset at each instant, so midnight and both DST transitions behave; v1 UTC
day indexes are re-anchored via that day's UTC noon (no streak loss).

Tests: 246 passing (208 existing kept green, 38 added), including forced-TZ
DST cases (`src/engine/streak-tz.test.ts`) and store-level sessions driven
through a faked sandbox (`src/state/store-review.test.ts`).

## Deliberately deferred

- **FSRS itself** — unchanged plan (see `docs/decisions.md`); this branch
  builds the honest inputs, not the new model.
- **Intro/practice logging** — the log records reviews (incl. corrective)
  only. If FSRS calibration wants first-learn events, add them then.
- **Log growth** — unbounded append (~300 bytes/record; years of daily use
  fit comfortably in localStorage). No pruning/compaction yet.
- **Multi-tab** — log append is read-modify-write, last-writer-wins, same
  posture as the snapshot. No cross-tab coordination.
- **Relearn ratings** — corrective completions ask no felt rating (it could
  not affect the schedule); their log records carry `rating: null`.
- **`attempt_count` "0" bucket** — marking lapsed without a graded run emits
  bucket "0" alongside the specified 1/2/3/4+.
- **elapsedMs is wall clock** — item entry to terminal event, idle included;
  no pause detection.
- **Extreme zones** — the v1 streak migration's UTC-noon anchor can shift the
  recorded day by one in UTC+13/+14; the count itself is always preserved.
- **Workspace artifact** — the sandboxed mount used for this session couldn't
  unlink files, so stale git lock files and `tmp_obj_*` leftovers were moved
  to `.git/stale-locks/` (plus a few unremovable `tmp_obj_*` under
  `.git/objects/*/`). All are inert; delete them normally from macOS if they
  bother you. `git fsck` is clean.

## Session 2 (same branch): routing, crash screen, phone-width review bars

**URL routing + deep links** (`src/router/routes.ts`, `src/state/store.ts`)
History-API routing with no router dependency: a pure route table
(parse / format / title, fully unit-testable) plus a thin store integration
in the same external-store style as everything else. Canonical paths: `/`
home, `/privacy`, `/:track` (javascript / react / vue / typescript — slugs
from the track labels; the short ids `js`/`ts` are accepted as aliases and
rewritten in place), `/:track/:conceptId` for lessons. Concept slugs ARE the
content ids: already stable kebab-case, unique, and the same key persistence
and analytics use, so a link and a memory record can only break together.
Refresh restores the view the URL names; back/forward replay through one
popstate handler; internal nav is pushState only (real anchors via a small
NavLink where links are new, so cmd-click still opens tabs); unknown paths
render a 404 view with a home link; document.title follows the route;
`?demo=1` rides along on every transition. Review flow stays OUT of the URL
deliberately: a review challenge lives at `/` (its entry point) and a browse
challenge at its concept's URL, so a mid-item refresh lands on the entry
point with the due queue intact. New track pages are linked from the home
section headings. SPA fallback for Cloudflare Pages in `public/_redirects`
(`/* /index.html 200`; static files win before redirects are consulted) and
a matching `rewrites` entry in vercel.json, which claims to be kept in sync.

**Error boundary** (`src/components/ErrorBoundary.tsx`, `src/main.tsx`)
Top-level class boundary that depends on nothing that can crash with the app
(no store import — persistence helpers and static markup only). Three escape
hatches ordered by destructiveness: Reload; Download my data (an importable
export envelope when the snapshot still parses, the raw localStorage strings
when it doesn't — corrupt data is exactly when a rescue copy matters most);
Reset saved data behind the same two-click arm/confirm pattern settings
uses, never silent. The catch emits `client_error` — the bare event name is
the whole payload, no message and no stack, because stacks can quote user
code. The privacy page lists the new event automatically and gained a
sentence saying exactly that.

**Phone-width review bars** (`src/styles/ui.module.css`, `RateBar`,
`OutcomeBar`, `DueBanner`, `ChallengeView`)
The rate and outcome bars were single-row flex with no wrap and clipped at
narrow widths. A shared `ui.reviewBar` (layout only; colors stay with each
component) wraps at 320px+: the long mono explainer gets `flex:1 1 220px` so
it fills leftover row space or drops to its own row, and the continue button
right-aligns via `margin-left:auto`, which keeps working after a wrap where
a `flex:1` spacer doesn't. The relearn/lapsed variants ride the same class.
DueBanner wraps the same way; the challenge top-bar title now ellipsizes
instead of forcing overflow.

Tests: 271 passing (246 kept green, 25 added) — route parsing/matching and
slug shape/uniqueness/round-trip over the whole content registry, plus
store-level routing: applyPath as the refresh/popstate path, transient
challenge state cleared on route arrival, and a stubbed-window init checking
alias canonicalisation, one pushState per nav, and popstate replay.

## Deferred (session 2)

- **Back buttons are blunt** — the lesson's "← concepts" and challenge Esc
  go home, not to the track page you may have come from; no scroll position
  restoration. The browser's own back button does the right thing.
- **Challenge state is un-addressable by design** — no `/review` URL; a
  mid-item refresh returns to the entry point. Drafts survive (persistence),
  the item session (attempts, hint tier, elapsed) intentionally doesn't.
- **Client-side 404s answer HTTP 200** — inherent to the `/* /index.html
200` fallback; fixing it needs an edge function, not worth it yet.
- **Per-route meta** — titles only; no per-route description/OG tags.
- **Raw rescue dump isn't importable** — when the snapshot no longer parses,
  the crash screen downloads the raw localStorage strings; Import backup
  (rightly) rejects that shape. It's a rescue copy for hand repair.
- **`client_error` has no crash-loop dedupe** — one event per boundary
  catch; a reload loop emits one per attempt.
- **320px verified by arithmetic + build, not on a device** — the widest
  row (two rate buttons ≈ 267px) fits 320 − 2×16 padding = 288px.
- **Workspace artifacts again** — the mount still forbids unlinking, so
  `vite build` can't empty `dist/`; stale `dist` trees were moved to
  `.git/stale-locks/` like the earlier leftovers. node_modules was installed
  from inside the sandbox; an interrupted first attempt truncated
  `posthog-js` (missing `dist/module.d.ts`) and was repaired by overlaying
  the published tarball — a fresh `npm ci` on a normal machine is cleaner.

## Session 3 (same branch): content versioning, generated counts, 2026 lessons, positioning

**Content versioning** (`src/types.ts`, `src/content/concepts.ts`, tracks)
The content model gains a global `CONTENT_VERSION` (now 2: metadata + the
lesson-accuracy pass; 1 was launch), an optional per-item `version` (absent
reads as 1 via `itemVersion()`), and required per-concept `meta`:
`prerequisites` (concept ids, within-track only by decision), `objectives`,
`difficulty` (foundational / intermediate / advanced), `runtime`
(`'worker-js'` — the only runtime that exists; the abstraction lands with a
DOM-harness engine), `tags`. All 23 concepts filled. `src/content/meta.test.ts`
validates completeness, in-track resolution, and acyclicity per concept.

**Draft invalidation on rewrite** (`src/state/store.ts`, `ChallengeView`)
Drafts key by `draftKeyAt(key, version)`: v1 is the bare item key — exactly
what every existing snapshot stored, so no schema bump and no migration — and
later revisions append `@v2`, `@v3`… When an item's version rises, the old
draft stops loading (stub/empty serves instead), stays in storage and exports
untouched, and is offered read-only in the challenge brief as "your old draft
(this challenge has been rewritten since)". `resetCode` clears only the
current revision's draft. New `ReviewRecord.itemVersion` (optional on read so
pre-versioning history survives validation; always written now) records which
revision a review actually measured. Memory records are untouched by version
bumps. Pinned end to end in `src/state/store-drafts.test.ts`.

**Generated counts** (`scripts/counts-lib.ts`, `scripts/generate-counts.ts`)
Docs claimed 69 graded items / exactly two variants per concept; reality is
100 items with 3–4 variants. `npm run generate:counts` (also `prebuild`) runs
via vite-node, derives per-track concept/item/variant/predict counts from the
registry, and emits `src/content/counts.generated.ts` (typed consts the hero
imports — no literals left in the app) plus `docs/counts.generated.md`.
`src/content/counts.generated.test.ts` recomputes from the registry and
byte-compares both artifacts (regeneration guard), and asserts README,
index.html, and SANDBOX.md still state the real totals (via `?raw` imports —
no @types/node needed). Real numbers: JS 6/26, React 6/26, Vue 6/26, TS 5/22 —
23 concepts, 100 items, 77 variants, 53 predicts.

**Lesson accuracy, 2026** (`tracks/react.ts`, `tracks/vue.ts`; prose only,
no exercise restructuring)

- r-stale: "two honest exits" is now three — `useEffectEvent` (stable since
  React 19.2) for reading current committed values from effect-fired
  callbacks without resubscribing; framed as the seam it exists for, not a
  licence to hide deps.
- r-memo: states outright that `useMemo` is a performance optimization, not a
  semantic guarantee — React may discard the cache, so correctness must
  survive a recompute.
- v-destructure: retitled "Where destructuring kills reactivity"; the pitfall
  stays true for `reactive()` state, with the Vue 3.5+ carve-out scoped
  precisely: destructured `defineProps` stays reactive inside its own
  `<script setup>` because the compiler rewrites reads to `props.x`; passing
  the binding onward is a read-once again.
- v-watch: notes that `watchEffect` tracks only reads made during the
  synchronous run — in an async effect, anything read after the first
  `await` is invisible to tracking.

**Positioning** (README, HomeView hero, index.html, `TRACKS` blurb,
docs/marketing/*) — approved direction: retention practice for frontend
developers who have learned the concepts before. Headline "Stop relearning
the same frontend concepts" replaces "Learn once. Keep it."; the audience is
stated plainly (assumes functions, objects, callbacks, components, hooks;
refreshers, not first introductions); "the deep track" claims are qualified
everywhere to "six JavaScript mechanics treated in depth", never broad
coverage. launch-assets carries the settled positioning block and corrected
counts; the opus build brief is marked historical rather than rewritten.

Tests: 310 passing (271 kept green, 39 added — 27 metadata, 6 draft
invalidation, 4 counts guard, 2 log-record validation).

## Deferred (session 3)

- **Stale-draft offer is view-only** — a collapsed details with the text;
  copying is manual by design (auto-restoring into a rewritten challenge is
  the exact thing the rule forbids). No per-draft delete either; wipe/reset
  clears them with everything else.
- **Metadata has no UI** — prerequisites, difficulty, tags, and objectives
  are validated data waiting for surfaces (prereq hints on cards, filters);
  nothing renders them yet.
- **Cross-track prerequisites** — deliberately empty (r-stale ← closures is
  real but is a curriculum decision, not an inference to sneak in).
- **`runtime` is a label, not an abstraction** — the store still constructs
  the one Sandbox unconditionally; a runtime registry arrives with the DOM
  harness engine, as planned.
- **`contentVersion` isn't stamped on log records** — only `itemVersion` is;
  the global version can be joined on ts ranges if it's ever needed.
- **index.html numbers are guarded prose, not auto-patched** — the counts
  test asserts the substrings; a managed-region rewriter felt like machinery
  ahead of need.
- **useEffectEvent and the defineProps carve-out are prose-only** — the
  worker harnesses model neither (no Effect Event slot, no SFC compiler), so
  no graded item exercises them; harness growth is the prerequisite.
- **App still ships React 18.3** — the lesson teaches current React
  truthfully; upgrading the app itself is a separate chore with no content
  dependency.
- **Static `<title>` carries the positioning; runtime home title is still
  bare "CodeRetain"** — per-route meta remains deferred from session 2.
- **Workspace artifacts, still** — the mount forbids unlinking: more
  `tmp_obj_*`, `HEAD.lock`/`index.lock`/`maintenance.lock` leftovers,
  timestamped vite configs, and superseded `dist` trees were moved into
  `.git/stale-locks/`. All inert; delete from macOS at leisure.

## Session 4 (same branch): runtime adapters and a real TypeScript runtime

Responding to the review finding that the TypeScript track executed plain JS —
learners never wrote TS syntax, read a diagnostic, or worked under strict.

**Runtime adapter protocol** (`src/sandbox/runtime.ts`)
Grading now goes through one interface: `RuntimeAdapter` — `id`, `prepare()`
(warm a lazy runtime), `execute(code, spec)` → one normalized, never-rejecting
result (per-check pass/fail rows, console output, error, timeout, fatal). The
store resolves a concept's `meta.runtime` to an adapter and grades only
through it; `WorkerJsAdapter` wraps the existing sandbox as a pure
pass-through (payloads and results byte-identical, pinned by test), so the
injectable fake sandbox in store tests kept working untouched. Lesson
run/reveal snippets and the concept example stay outside the protocol — they
are authored JS and always execute in worker-js.

**TypeScript runtime** (`src/sandbox/ts/`: `grade.ts`, `libs.ts`,
`ts-worker.ts`, `adapter.ts`)
The real compiler (typescript 5.9, already a devDependency) runs in its own
Web Worker over an in-memory compiler host: `strict: true` by default,
target/lib per item spec (default es2020), the ES lib `.d.ts` set bundled into
the worker chunk as `?raw` strings — deliberately no DOM lib, because the
sandbox has none, plus an ambient `console` declared exactly as the harness
injects it. Type-level checks graded before any execution: `no-errors`,
`diagnostic` (a specific TS code must be present — with present/absent/
wrong-code semantics), `inferred-type` (checker's type-to-string of a named
top-level declaration), `emit` (substring expectations on the emitted JS).
Diagnostics surface editor-style — `label-of.ts(3,36): error TS2769: …` — in
the existing results dock. Runtime outcomes execute the **emitted** JS through
the ordinary worker-js sandbox with the item's tests appended, and only after
type-checking passes: on type errors every runtime test row reads "not run —
fix the type errors first" and nothing executes.

Security stays on the existing pattern: eval remains scoped to
`/sandbox-worker.js` alone; `/ts-worker.js` (fixed root-level name, like the
sandbox worker, so the per-path CSP rules can address it) ships
`default-src 'none'` with no eval — it parses, checks, and emits only — and
shadows the same network globals (`public/_headers`, `vercel.json`, both
updated in sync). The compiler worker is deliberately kept alive across runs
(no learner code ever executes in it; rebooting means re-parsing the
compiler); a type-check over its 10s budget terminates it and the next run
boots clean. Execution still gets a fresh sandbox worker per run.

**Bundle discipline** — the compiler loads via dynamic import + worker fetch,
first TS item only. Measured on this build: initial chunk 1,227,913 B
minified (was 1,223,413 B — +4.5 KB of adapter plumbing, +0.37%); lazy
adapter chunk 2.15 KB (1.19 KB gzip); `ts-worker.js` 4,198.75 KB raw /
1,068 KB gzip, fetched on demand. Zero compiler symbols in the initial chunk
(grep-verified).

**Converted items** — all four `t-narrow` items (the concept the review's
example named), `meta.runtime: 'typescript'`, each bumped to `version: 2` so
stale drafts stop auto-loading:

- `t-narrow.intro` (write, `format-value.ts`) — typed union parameter; graded
  checks: no errors **and** the checker must infer
  `(x: string | number | unknown[] | null) => string` with no annotation.
- `t-narrow.v1` (predict) — compiles clean under strict; the literal
  `NaN === NaN` line had to move through a `selfEqual` helper because the
  checker now refuses it outright (TS2845), which the item text teaches.
- `t-narrow.v2` (debug, `label-of.ts`) — the showcase: the stub **is** a
  compiler error (`Object.keys` on `object | null`, TS2769 with "Type 'null'
  is not assignable to type 'object'"); reordering the guards makes the
  specific error disappear and the runtime tests run.
- `t-narrow.v3` (predict) — `describe(x: unknown)` with real `instanceof`/
  `in` narrowing; the `('bad' as unknown)` cast and `String(x.id)` are what
  strict TS charges for the same output.

The selftest calibrates TS items through the same `TypeScriptAdapter`
production uses — real compiler in-process, worker source as executor — so
stubs failing, solutions passing, and predict outputs matching now cover
type-level grading too. The editor gets the CodeMirror TS dialect for
typescript-runtime concepts.

Tests: 337 passing (310 kept green, 27 added — 17 compiler-host grading, 10
adapter protocol/refusal conformance).

## Deferred (session 4)

- **The other four TS concepts stay on worker-js** — t-union, t-exhaust,
  t-structural, t-unknown still execute plain JS. A full content pass converts
  them later; each needs what t-narrow got (annotated stubs/solutions that
  calibrate under strict, TS-aware paras and hints), not just a meta flag.
- **Lesson snippets are worker-js everywhere** — run/reveal blocks and the
  concept example execute as JS even in a typescript concept, by design; the
  content pass owns converting lesson code.
- **No in-editor diagnostics** — no tsserver/LSP; the compiler speaks only
  through the results dock on a run. The dock's footer line also still reads
  "isolated Web Worker · 2s execution timeout" with no mention of the
  type-check phase or its 10s budget.
- **`/ts-worker.js` is unhashed** — required for the per-path CSP rule (same
  tradeoff `/sandbox-worker.js` made); it forgoes `/assets/*` immutable
  caching and relies on default revalidation after deploys.
- **Compiler worker lifetime** — persistent by design; `dispose()` exists but
  the store never calls it (matching how the Sandbox instance already lives
  for the session). Repeated identical compiles (re-running an unchanged
  predict) are not memoized.
- **Module workers assumed** — `type: 'module'` worker for the compiler;
  browsers without module-worker support lose typescript items only
  (worker-js grading is unaffected).
- **`diagnostic` checks describe solutions, not stubs** — no shipped item
  _requires_ an error to be present in a correct submission yet; the
  present/absent/wrong-code semantics are exercised by tests and wait for an
  item type that wants them (e.g. "make this line stop compiling").
- **Workspace artifacts, as ever** — more timestamped vite configs and the
  superseded `dist` tree moved into `.git/stale-locks/` (the mount still
  forbids unlinking). Inert; delete from macOS at leisure.

## Session 5 (same branch): Playwright end-to-end coverage for the core loop

**Suite** (`playwright.config.ts`, `e2e/`) — @playwright/test 1.61, one
chromium project, 11 specs. The webServer command is `npm run build && npm
run preview`, so every run exercises the production artifact, never the dev
server. New scripts `test:e2e` / `test:e2e:ui`; specs are `e2e/*.spec.ts`
with their own tsconfig (`e2e/tsconfig.json`, types: node), so vitest
(include `src/**/*.test.ts`) and the app build never see them, and the app
project never depends on @playwright/test. `test-results/`,
`playwright-report/` gitignored.

**Preview now serves the deploy headers** (`vite.config.ts`,
`previewDeployHeaders`). `vite preview` used to serve dist with no response
headers — meaning no CSP, the exact configuration difference that once broke
live with an `EvalError`. The plugin parses `public/_headers` itself (the
deployed file, not a copy: trailing-`*` patterns, later rules layering,
`! Header` detaching) and applies it per request in configurePreviewServer.
One spec pins the result — the page policy on `/` and on deep-link fallback
paths, `default-src 'none'; script-src 'unsafe-eval'` on
`/sandbox-worker.js`, `default-src 'none'` on `/ts-worker.js` — so the
replication can't drift without the suite failing.

**Specs** (all passing):

- _core-loop_ (3) — seeded due review (localStorage snapshot v2), deep link
  `/javascript/closures` renders the lesson, home queue starts the review,
  a real keystroke edit in CodeMirror, run → graded failure (no eval fatal),
  conceptual hint revealed, the registry solution pasted (imported from
  `src/content`, never copied), pass → the rate bar is capped (no ×1.3
  promise, "assisted recall" note) → rate → **"Relearned." with
  confirm-it-tomorrow and no "next due"**. A second test walks the whole
  ladder: solution-revealed pass → "scheduled as a lapse", never the
  long-interval outcome. A third is the control giving those NOT-assertions
  teeth: unassisted pass → "Retained.", `stability 4d → 11d`, `easy ×1.3`,
  `+7d stability`.
- _routing_ (3) — deep link + reload restores the lesson (title included);
  `/js/closures` canonicalises to `/javascript/closures` in place; unknown
  paths render the 404 view with the failing path shown and a working link
  home.
- _drafts_ (1) — replace the buffer, dispatch `pagehide` inside the ~1s
  debounce window, reload, re-enter the challenge: the draft serves instead
  of the stub.
- _sandbox-csp_ (3) — the header pin above; worker-js grading under the
  deployed CSP (the closures stub deterministically passes 2/5 — each test
  re-runs the module — then the solution 5/5 and "Learned." / "first review
  tomorrow"); the typescript runtime end to end: a planted `TS2322` surfaces
  editor-style, runtime rows read "not run — fix the type errors first",
  the clean solution grades 8/8 (2 type-level checks + 6 tests). The TS spec
  carries a 240s budget for the lazy ~4 MB compiler worker and skips with an
  annotation if the chunk can't come up headless, rather than lying.
- _mobile_ (1) — the review runs at desktop width, then the viewport
  squeezes to 320×700 with the bars mounted (the same relayout a rotating
  phone performs): rate bar has no hidden overflow (`scrollWidth`), both
  buttons and the note sit fully inside the viewport, the note actually
  wrapped below the label, the document gained no sideways scroll; outcome
  bar checked the same way.

Selectors are testids/roles/text; the minimal added testids: `rate-bar`,
`rate-hard`, `rate-easy`, `rate-note`, `outcome-bar`, `outcome-title`,
`outcome-detail`, `outcome-continue`, `run-tests`, `start-challenge`,
`start-reviews`, `challenge-mode`, `hint-reveal`, `results-head`.

**Running it** — on macOS: `npx playwright install chromium` once, then
`npm run test:e2e` (the config builds and previews itself). While iterating,
keep `npm run preview` running and reuseExistingServer skips the rebuild.
Full suite this session: 11 passed headless in ~3s after the build.

## Deferred (session 5)

- **320px is asserted by resize, not driven end to end** — at a genuine
  320px viewport, Playwright's center-point clicks into the CodeMirror
  content were repeatedly intercepted by neighbouring elements in the
  stacked layout (nested scroll containers: main and the challenge grid), so
  the flow runs at desktop width and squeezes after. Whether that
  interception is a real narrow-phone touch-target problem or an automation
  artifact deserves five minutes on a device.
- **The e2e typecheck is its own project** — `npx tsc -p e2e/tsconfig.json`;
  the four-command gate is unchanged and does not cover `e2e/`.
- **Chromium only** — firefox/webkit are one `projects` entry away but
  unmeasured here.
- **Not covered** — predict items (PredictPane), "Mark lapsed"/give-up,
  corrective completions, settings export/import/reset, the email prompt
  (never renders without `VITE_TALLY_FORM_URL`), and the `visibilitychange`
  sibling of the pagehide flush (`visibilityState` can't honestly be forced;
  both paths share `flushPendingSaves`).
- **Headers are pinned against preview, not the live deploy** — the manual
  post-deploy checklist in `docs/SANDBOX.md` still stands.
- **Sandbox mechanics, this session only** — the Linux workspace lacked
  `libXdamage.so.1` (no sudo, so it was extracted from the Ubuntu package
  into `~/extra-libs` and passed via `LD_LIBRARY_PATH`), and the runner
  hung silently until the undeletable `test-results/` directory was moved
  into `.git/stale-locks/` — on this mount, run with `--output` pointing
  off-mount. None of this applies on macOS. More `tmp_obj_*`, `HEAD.lock`/
  `index.lock`, timestamped vite configs, and superseded `dist` trees moved
  to `.git/stale-locks/`, as ever.

## Session 6 (`feat/ts-runtime-concepts`): the rest of the TypeScript track

Closes the four deferrals session 4 left behind: the remaining concepts, the
`diagnostic` check that no item used, in-editor diagnostics, and the unhashed
compiler worker.

**All five TS concepts now run on the `typescript` runtime.** t-union,
t-exhaust, t-structural and t-unknown were converted the way t-narrow was —
annotated stubs and solutions that calibrate under `strict`, TS-aware paras
and hints — not by flipping `meta.runtime`. Every item is at `version: 2` so
drafts written against the JS versions stop auto-loading, and editor items
have `.ts` file labels because the label is the filename the compiler reads
(a `.js` name would have been type-checked as JavaScript).

The stubs fail on their merits under the compiler, which is the point:

- `t-union.intro` (`area.ts`) — `shape.radius` on the union is TS2339 naming
  the variant that lacks it; the solution's graded checks are no-errors plus
  the inferred `(shape: Shape) => number`, which only holds once the switch is
  exhaustive.
- `t-union.v2` (`reducer.ts`), `t-structural.intro` (`has-shape.ts`) — the
  declared return type makes the empty body TS2355.
- `t-exhaust.intro` (`status-label.ts`) — the missing `'refunded'` case is
  TS2366 before it is a runtime leak.
- `t-exhaust.v2` (`toggle.ts`) — both blanks are compile errors: TS2534 (a
  `never`-returning function with a reachable end point) and TS2366.
- `t-unknown.v2` (`score-label.ts`) — naming the parsed value `unknown`
  instead of `any` turns the shallow guard into TS18047 + TS2339, so the
  compiler refuses before the tests can even run.
- `t-structural.v2` (`render.ts`) and `t-unknown.intro` (`parse-config.ts`)
  type-check **clean** and still fail their tests — a lying type predicate and
  `JSON.parse`'s `any` respectively. Both are the concept's own lesson.

Where a predict has to demonstrate a leak the checker would have caught, the
escape hatch is in the code and named in the brief: an `any[]` event bus, an
`asPlan`/`asLight` cast that launders a string into a literal union, a
`String(...)` where the checker refused `string + (string | undefined)`. "This
is what it costs to write the bug in TypeScript" is the lesson, not a porting
accident. Every predict's expected output is byte-identical to the JS version
it replaces except where a line was deliberately restructured.

**Two items graded by a diagnostic alone**, which the `TsCheck` schema already
supported and no content used (session 4 deferred it explicitly). They carry
`tests: []` — an expected error means `typesOk` is false, so runtime rows
could only ever read "not run", and the compiler's refusal is the whole
deliverable:

- `t-exhaust.v4` (`ship-label.ts`) — the stub's `assertNever(value: any)`
  compiles and hides a forgotten variant; changing the parameter to `never`
  produces TS2345 naming `'returned'`. Check: `{ kind: 'diagnostic', code:
2345 }`.
- `t-unknown.v5` (`read-port.ts`) — `const data: any = JSON.parse(json)`
  compiles; `unknown` makes the unguarded read TS18046. Check:
  `{ kind: 'diagnostic', code: 18046 }`.

Content is 102 graded items (was 100); README, `index.html`, `docs/SANDBOX.md`
and the generated counts move with it.

**In-editor diagnostics** — `RunResult` gained `diagnostics: CodeDiagnostic[]`
(code, message, 1-based line/col, length, formatted). The TypeScript adapter
attaches it to every non-fatal result including clean ones, because an empty
list is what clears the previous run's markers; worker-js attaches nothing,
which reads the same way. The store holds it as `AppState.diagnostics`,
cleared on navigation, item entry and reset-to-stub. The editor draws them
with `@codemirror/lint` (`setDiagnostics` + `lintGutter`, the gutter only for
typescript items so JS items don't gain a column). The line/col-to-offset
translation is a pure function over a CodeMirror `Text`
(`src/lib/diagnostics.ts`) with tests that assert on the text a marker covers
rather than on the numbers. The dock output is unchanged.

**The compiler worker is hashed and cached forever** — `ts-worker-<hash>.js`,
still at the root so the per-path CSP rules can address it and it stays out of
`/assets/*`. `public/_headers` and `vercel.json` now match the `/ts-worker-*`
family and add `Cache-Control: public, max-age=31536000, immutable` alongside
`default-src 'none'`. Nothing in the app names the file — Vite rewrites the
`new Worker(new URL(...))` call site — and the CSP spec reads the hashed name
out of the artifact it is testing.

Tests: 348 passing (337 kept green, 11 added — 7 diagnostic-offset mapping, 2
adapter diagnostic pass-through, 2 new content items). Full e2e: 11 passed on
chromium against the production build, the TS spec graded for real rather
than skipping.

## Deferred (session 6)

- **Markers go stale between runs** — CM6's lint state maps decorations
  through edits, so a marker follows the code it was attached to, but nothing
  re-checks as you type. There is no tsserver/LSP and no debounced background
  compile; the markers describe the last graded run until the next one. A
  learner who fixes a type error sees the squiggle persist until they re-run.
- **No hover-to-explain beyond the compiler's own message** — `source` is set
  to `TS<code>` so the code is visible in the lint tooltip, but there is no
  link-out and no "did you mean" quick fix.
- **The dock footer still says "isolated Web Worker · 2s execution timeout"**
  on typescript items, with no mention of the type-check phase or its 10s
  budget. Carried from session 4, still true.
- **Lesson snippets stay worker-js** — run/reveal blocks and the concept
  `example` execute as plain JS even in a typescript concept, by design: they
  demonstrate the runtime consequence, which is what survives compilation.
  The converted concepts' lesson bodies are untouched.
- **Diagnostic items are graded on the code, not the reasoning** — passing
  `t-exhaust.v4` needs TS2345 to be present; a submission that produces it
  some other way (deleting a case) would also pass. The prose asks for the
  intended change and the hints teach it, but nothing enforces it.
- **`vercel.json` uses `/ts-worker-:hash.js`** — path-to-regexp, unverified
  against a live Vercel deploy; the production host is Cloudflare Pages and
  `public/_headers` (verified against `vite preview`, which replays it) is
  the one that ships. Anyone switching hosts should re-check that rule.
- **Content versioning cost** — every converted item is `version: 2`, so any
  draft a learner had on the old JS versions is now recoverable text rather
  than a loaded buffer. Correct, and worth saying out loud.

---

# Session 7 — review integrity (`fix/review-integrity`, 2026-07-27)

Two defects that let a measurement record something the learner never did.
Both were found by re-reading `src/state/store.ts` against the review outline;
neither had a tracking entry. Everything downstream — FSRS, per-variant
calibration, the item-mix rebalance — reads or rewrites what these two
corrupt, so they went first.

## What changed

**A grading run can no longer outlive its item** (`src/state/store.ts`)
`runOnce` and `gradePredict` awaited the runtime and then wrote their result
unconditionally. Navigate mid-run and the reply landed on whatever was on
screen: results, `passed`, memory, streak, and a review-log line for an item
that was never answered. Every run now opens a `RunContext` — `runId`,
concept, item key, mode, variant index — frozen before the first await and
re-checked after it. A run that is no longer the newest, or whose item has
moved, writes nothing at all. `enterItem`, `navigateTo` and `applyPath`
withdraw the run in flight, which also covers the next review in a queue,
since that enters through `enterItem` without a navigation.

`routePatch` now clears `running`. Without it the withdrawn run's `set` was
the only thing that would have stopped the spinner, and it no longer fires.

**Withdrawal reaches the runtime, not just the store**
`RuntimeAdapter.execute` takes an `AbortSignal` and `RunResult` grew an
`aborted` flag. `Sandbox.run` treats abort exactly like its timeout — it
terminates the Worker — which is free here because worker-js already builds a
fresh Worker per run. The TypeScript adapter checks the signal before and
after the compile and passes it to the execution half, but deliberately does
not terminate the compiler worker: no learner code runs in it and killing it
throws away the parsed compiler and lib cache. Doing this at two adapters is
the cheap moment; `dom`/`react`/`vue` would each have needed it.

The first draft of this passed the signal into `WorkerJsAdapter` but the
`JsRunner` closure in `runtimeFor` still dropped it on the floor. The
"withdraws the run at the sandbox" test is what caught that, and it is why
that test asserts on the signal the sandbox actually received rather than on
observable store state.

**A completed item no longer prefills its own answer** (`src/state/store.ts`)
Drafts are keyed by item and were only ever deleted by reset-to-stub. When a
variant cycled back the learner's own correct solution was already in the
buffer: open, run, pass. The scheduler credited an unassisted first-attempt
pass and `logReview` wrote one into the append-only log, where it is
indistinguishable from real recall and immutable by design. `commitMem` and
the practice branch now drop the current revision's draft before the state is
persisted, covering intro pass, practice pass, rated review, corrective
completion and marked lapse. Failed and abandoned work keeps its draft, and
older revisions stay recoverable through `staleDraftFor`.

## Tests

`src/state/store-runguard.test.ts` (9) and eight cases added to
`store-drafts.test.ts`. The sandbox fake parks each run until the test
releases it, so "finished after navigation" is deterministic rather than a
race. Checked against `main`'s `store.ts`: 13 of the new cases fail there and
all pass on the branch. 439 tests total, gate green.

## Deferred (session 7)

- **The log still contains whatever the prefill defect already wrote.**
  Records are immutable and carry no provenance field, so a fabricated
  unassisted pass cannot be told from a real one after the fact. Anything
  that calibrates on this history — FSRS especially — needs a policy for the
  pre-fix window: date-cut it, or accept the contamination and say so.
- **No e2e coverage for either regression.** The store tests are the net;
  the browser suite has no stale-run or completed-draft spec, and the outline
  wants both in the Chromium CI subset.
- **Multi-tab is still unhandled.** `appendReview` is a read-modify-write on
  one localStorage key with no `storage` listener and no `BroadcastChannel`,
  so two open tabs can lose review records. Unrelated to these two defects,
  found while reading the same paths.
- **`continueAfter` still routes home instead of chaining into the new
  concept** (outline Phase 2.1), untouched here.

# Session 8 — multi-tab coordination (`fix/multi-tab-coordination`, 2026-07-28)

Carried from session 7's deferred list, where it was written down as "two open
tabs can lose review records". Reading the paths again turned up a second,
wider hole under the same assumption: both storage keys were written as if
there were only ever one tab.

## What changed

**The snapshot could revert a whole session** (`src/state/persistence.ts`,
`src/state/store.ts`)
`persist()` writes `mem`, `streak` and `drafts` wholesale from memory. A tab
left open since before another tab's review session still holds its boot-time
state, so its next debounced draft save — one keystroke — put that state back
over everything the other tab earned. This was never tracked and is strictly
worse than the log race it was found next to: the log at least kept the
history, the snapshot is what the scheduler reads.

`mergeSnapshots` folds another tab's snapshot into this one under rules that
can only move progress forward. `reps` only ever increases, so the higher
count is the later state for a concept, with lapses, `vNext` and `dueAt` as
tie-breaks for the outcomes that leave reps alone. The streak keeps the later
day, and the longer count within the same day. Drafts keep local text — that
is the buffer being typed into right now — and adopt keys only the other tab
has. `clockOffset` stays local because the demo clock is per-tab tooling.

**The review log could drop a record** (`src/state/persistence.ts`)
`appendReview` was a read-modify-write on one key with no lock between the
read and the write, so of two concurrent appends the later could be built on a
read that predates the earlier one. Records now carry an `id`, which makes two
views of the log mergeable; records written before ids fall back to a
structural identity (`ts`, concept, variant, attempts, elapsed — one learner
cannot finish the same variant twice in the same millisecond). Each append
folds in a tab-local shadow of its own records, so a clobbering write repairs
itself on the next append, and `repairLog` does the same without waiting for
one.

`mergeLogs` deliberately does not sort. `ts` is the ordering key for anything
that cares, and rewriting positions would be editing a log whose entire value
is that it is never edited.

**Telling an append from a wipe**
The shadow creates a new hazard: after a reset or an import in another tab, a
tab that still holds its own records would helpfully restore exactly what the
learner asked to be rid of. The persisted log now carries an `epoch` that
changes only on `replaceLog` (import) and `clearLog` (reset); a tab that sees
an epoch it did not write drops its shadow instead of repairing. For that
signal to survive, reset leaves an empty log behind rather than removing the
key — a missing key now means "this origin has no history yet", which is also
what makes the module-level shadow safe to carry between tests.

**Two reconcile points, neither of which writes back**
A `storage` listener folds another tab's write in as it lands. `storage` fires
only in the tabs that did not do the writing, which is what makes it the
honest signal, but it is delivered once and never replayed — a tab frozen or
restored from the back/forward cache misses every write it slept through. So
the same `reconcile()` also runs when the tab returns to the foreground.
Neither path saves: the merged state reaches disk on this tab's next real
action, and a handler that wrote would bounce an event straight back at the
tab that started it. The listener takes the event's key rather than its
`newValue`, which is only a snapshot of the moment the event was queued.

The view is left alone in both paths. Whatever challenge is open in this tab
belongs to this tab; only the progress underneath it is reconciled. The one
exception is an adopted reset, which mirrors `wipeAll` in memory — split out
as `resetInMemory` precisely so honouring another tab's wipe cannot clear
storage again and bounce the wipe back around.

A snapshot key that is absent is only read as a reset when this tab has saved
before (`savedAt !== null`). Otherwise a brand-new learner switching tabs
would be bounced home by a wipe that never happened.

## Tests

26 new cases: 17 in `src/state/persistence.test.ts` (merge semantics, the
stale-read race, repair, epoch handover, the tombstone) and a new
`src/state/store-multitab.test.ts` (9) driving the store's public surface with
a second tab's write going straight into the same map.

Verified by mutation rather than by assertion alone: neutering the three fixes
in turn — `mergeSnapshots` returning the local state, `appendReview` going
back to a blind push, `repairLog` returning false — fails 12 of the 26. The
other 14 pin the give-up paths, which those mutations leave intact. 465 tests
total, gate green.

## Deferred (session 8)

- **Nothing coordinates a run in flight.** Two tabs can hold the same item
  open and both grade it. The records merge cleanly and the memory merge takes
  the further-along side, so nothing is lost or double-counted in the
  scheduler, but the learner did the review once and the log says twice. A
  lock would need a real leader election; not attempted.
- **`mergeSnapshots` is a heuristic, not a CRDT.** It cannot lose progress,
  but a concept reviewed in two tabs within the same interval keeps one tab's
  stability and difficulty and discards the other's. Honest per-field
  reconciliation needs a per-concept updated-at stamp, which is a schema
  change and belongs with the FSRS migration.
- **No e2e coverage.** Playwright can drive two contexts against one origin,
  which would exercise the real `storage` event rather than a called method.
  The store tests are the net today.
- **`npm run format` is not safe to run.** Prettier reformats the entire repo
  under the current config — the committed tree was never formatted with it.
  It is listed in AGENTS.md but is not in the gate; running it produces a
  repo-wide diff and nothing else.

# Session 9 — FSRS migration (`feat/fsrs-migration`, 2026-08-02)

The item TODO.md called "FSRS migration on top of the append-only review log;
log pruning; multi-tab coordination; per-variant difficulty calibration". Those
turned out to be one change rather than four: each of the others needed a schema
field, and there is no sense bumping the persisted shape twice.

## What changed

**FSRS-6 replaces the SM-2-ish model** (`src/engine/fsrs.ts`, new)
Hand-rolled, no runtime dependency. `ts-fsrs` enters as a devDependency so
`fsrs-oracle.test.ts` can fuzz every function against it — ~30k cases across
the state space, agreement asserted to 1e-8, plus 200 forty-review chains
because per-call agreement can hold while drift accumulates. `fsrs-bundle.test.ts`
asserts it stays out of anything that ships.

It caught a bug on its first run. `nextDifficulty` reverts toward D₀(Easy),
which must be the _unclamped_ value — about −4.77 under the FSRS-6 defaults.
Clamping it into 1–10 first is the obvious reading and shifts every difficulty
update by a constant 0.0058. No hand-written test case would have found it.

**Grades are derived from the session** (`src/engine/grade.ts`, new)
FSRS wants Again/Hard/Good/Easy; we have no how-did-it-feel buttons and
shouldn't. Solution revealed, failed first attempt, and hint code seen all map
to Again — all three mean the memory was not there today. A conceptual hint that
carries no code is Hard: the learner still produced the answer. The easy rating
can only promote a clean unaided pass, which is now asserted as a property
across the whole signal space rather than left to branch order.

**Schema v3** (`src/state/persistence.ts`)
`difficulty` moves from 0–1 to FSRS's 1–10 and is rescaled linearly on load —
the old value only ever encoded lapse count, so ordering is what survives, and
FSRS reverts difficulty toward the mean within a few reviews anyway. `stability`
carries over untouched; both models count days. `lastReview` is new and is
reconstructed _exactly_ rather than estimated: v2 always set `dueAt` to review
time plus stability days, so subtracting inverts the rule that wrote it. A
never-reviewed concept migrates to the zero sentinel rather than v2's default
1-day memory, which would have invented a schedule.

**The pre-fix window is labelled** (`provenance` on ReviewRecord)
Decided in session 7's deferred list, implemented here. Records written by a
fixed build carry `provenance: "verified"`; absence is the signal. `state/calibration`
reads only stamped records, display and export read everything. Nothing is
deleted and nothing is rewritten.

**Per-field cross-tab reconciliation** (`updatedAt`)
Session 8 deferred this as needing a schema stamp. `laterMem` now asks
`updatedAt` first and falls back to the v2 reps ladder for older records. It
still picks a whole record rather than merging fields — under FSRS stability and
difficulty are derived from each other, so a field-wise merge yields a state
neither tab ever held.

**Log pruning** (`pruneLog`)
Cap of 20,000 records, ~4 MB, which a learner doing 50 reviews a day reaches in
about a year. Worst-value-first: unstamped records go before stamped ones (they
already cannot be calibrated against), then oldest before newest, but never the
last 20 records of any concept — a concept reviewed twice a year must not lose
its history to one reviewed daily. Survivors keep their original order.

**Per-variant calibration** (`state/calibration.ts`, new)
Clean-rate, gave-up rate and median elapsed time per variant, grouped by variant
_and_ item version because a rewrite is a different measurement instrument.
`miscalibratedVariants` flags items nobody passes and items everybody passes.
This does not feed the scheduler — it feeds authoring.

**`statusOf` asks the real question**
"Fragile" was "overdue by more than half your stability", a proxy. It is now
"recall probability below 0.85", which is what the label claims. The threshold
is calibrated to land where the old rule landed (R ≈ 0.87 at the old trigger)
rather than picked for roundness: the power curve is very flat at long
intervals, and a rounder 0.7 would not flag a 30-day concept until it was nine
months overdue.

## Tests

109 new (465 → 574). Verified by mutation, five reverts:

| mutation                                      | caught by              |
| --------------------------------------------- | ---------------------- |
| mean reversion targets the clamped D₀(Easy)   | 4 oracle cases         |
| `appendReview` stops stamping provenance      | 4 persistence-v3 cases |
| `isReviewRecord` accepts any provenance value | 1                      |
| `laterMem` ignores `updatedAt`                | 1                      |
| `pruneLog` drops the per-concept floor        | 1                      |

The provenance mutation initially caught **nothing** — every calibration test
built its records by hand, so the one place the stamp is applied had no coverage
and the entire date-cut policy rested on an untested line. That is the gap
mutation testing exists to find, and it is why the five reverts are run rather
than assumed.

Existing scheduler and store tests moved off pinned SM-2 numbers onto
properties — orderings, bounds, and "the interval is the stability rounded".
Exact figures belong in the oracle test, where they are checked against a
reference rather than against themselves.

## The browser suite, and the copy that stopped being true

I called all of the above done on a green `vitest`. It wasn't done. Playwright
is kept out of CI on purpose (the reasoning is in `.github/workflows/ci.yml`),
which means somebody has to run it by hand, and I didn't. Nine of the 27
chromium specs were failing.

So, for anything that touches the scheduler, the outcome copy or the persisted
schema, the unit gate on its own isn't enough. That's the lesson and it's why
this section exists.

Three of the nine were just copy drift. Two more were the schema version pinned
to a literal `2` and the intro's "first review tomorrow", which is day two now.
The other four were behaviour changes, and I updated those specs deliberately
rather than search-and-replacing them.

- A pass that recovered after a failed first attempt used to keep its stability
  and come back tomorrow. SM-2 had a separate relearning branch that charged
  nothing for the failure. FSRS grades the first attempt, so this is a lapse
  and stability shortens, 4d down to 0.9d on the seeded fixture. The specs
  asserted `not.toContainText("next due")` because of the old behaviour. That
  assertion still holds, since the lapse line says "confirm it tomorrow"
  instead, but it means something different now.
- A corrective completion after "mark lapsed" used to hold the shortened
  stability flat. It recovers now, from the lapsed value rather than back to
  where it started. The lapse still costs you something, and that's the part
  worth asserting.
- Reading the solution during relearning now shortens stability again instead
  of holding it. It lapses on top of a lapse, which is what it is.

Two bits of product copy stopped being true the moment the model changed. I
fixed both here rather than leaving them, because they were promises the
scheduler no longer keeps.

- The rate bar said **"easy multiplies the new interval by 1.3"** and put a
  `×1.3` badge on the button. That's exactly what SM-2 did. FSRS has no
  multiplier at all. "Felt easy" grades the review Easy instead of Good, and
  how far that stretches the interval depends on the concept's own stability
  and difficulty, so no fixed number is honest. The copy now says which
  direction it goes, "easy stretches the next interval further than a plain
  pass", and leaves the arithmetic to the outcome line, which reports the real
  before and after.
- The give-up affordance promised **"stability ×0.4 (min 0.5d) · difficulty
  +0.15"**. Also SM-2's flat rule, word for word. FSRS scales a lapse by how
  established the memory was, so a concept you've held for a year lands much
  softer than one you've held for a week. It reads "stability shortens in
  proportion to how established it was, never to zero, difficulty rises" now.

The specs moved onto properties, same move the unit suite already made. There's
a new `stabilityShift(page)` helper in `e2e/helpers.ts` that reads the rendered
`stability Xd → Yd` back out of the outcome line, and the specs assert which
way it moved. A clean pass grows it. A lapse shortens it without hitting zero.
Pinning the actual numbers would turn every spec into a change-detector that
needs re-blessing whenever the weights move, and the weights are the one thing
the oracle test already checks against a reference implementation. The export
spec reads `SCHEMA_VERSION` from the source now instead of pinning `2`, so the
next bump can't slip through.

Two mutations, chromium only.

| mutation                                                         | caught by |
| ---------------------------------------------------------------- | --------- |
| `gradeOf` returns Good for a failed first attempt                | 2 specs   |
| the FSRS `Again` branch holds stability instead of shortening it | 6 specs   |

**81/81 across chromium, firefox and webkit.** One nice accident. The three
specs `main` added in session 8's follow-up seed a `v: 2` snapshot with an old
0 to 1 difficulty and no `lastReview`, and they pass on the merged tree, so the
browser suite drives the v2 to v3 migration end to end without anyone building
it. That closes the last deferred item below.

## Deferred (session 9)

- **Weights are the population defaults.** Per-learner optimisation needs a fit
  over the log; `canCalibrate` gates it at 400 stamped records and nothing
  implements the fit yet. Until then everyone gets the same schedule.
- **Nothing surfaces calibration coverage.** `calibrationCoverage` and
  `miscalibratedVariants` compute; no view reads them. The honest answer to "why
  does my scheduler feel generic" may be "there are 40 usable records", and
  right now nobody can see that.
- **Two tabs can still both grade one item.** Unchanged from session 8 and now
  the last multi-tab hole; the records merge and the memory merge takes the
  later side, but the log says two reviews for one.
- ~~**No e2e for the upgrade path.**~~ Closed incidentally: `e2e/helpers.ts`
  seeds a `v: 2` snapshot, so every spec that seeds a due review also drives
  `load()`'s v2 → v3 migration in a real browser.

# Session 10 — the double-grade guard (`fix/multi-tab-double-grade`, 2026-08-02)

Two tabs, same item. You solve it in one, switch to the other where your answer
is still sitting in the buffer, hit run, and it grades a second time. One
recall, two lines in the log.

Session 8 found this and parked it, guessing it would need real leader election
between tabs. It doesn't.

## What changed

**The guard** (`src/state/store.ts`)

`reps` and `vNext` both go up exactly once per graded review, so the pair
already identifies a version of the item that's only allowed to be graded once.
`enterItem` grabs that pair on the way in, and `revisionSuperseded` checks it
again at commit. A grade that shows up for a version that has already moved on
gets turned away.

I looked at using a lease and dropped the idea. You'd have to take the lease
before the learner starts typing and release it on a tab that might just get
closed, and all of that machinery would be protecting a counter we already had.

Turning a grade away isn't the same as throwing it out. `declineSupersededGrade`
takes the state that won, since that tab really did grade a real attempt. It
ends the session and says "already completed in another tab". The duplicate log
line goes. The review stays.

**Saving merges now** (`store.persist`)

I only found this one because the guard wouldn't fire on the intro path.
Session 8 made the snapshot mergeable and reconciled it on the `storage` event
and on foreground, but every save in between still went out wholesale. That
meant our own save could wipe the other tab's review a moment before the guard
went looking for it. Both of those hooks are notifications, and notifications
get missed. A frozen tab will miss one. So will a bfcache restore, or two writes
landing closer together than the event loop.

`persist` folds disk in first now. The same hole was open in production, and
closing it is what makes disk reliable enough to read the token off.

Drafts stay out of that merge on purpose. `mergeSnapshots` unions the draft
keys, and a union can't say "this one was deleted". So folding disk back in on
every save brings back exactly the drafts session 7 clears on completion. Your
finished answer lands back in the buffer and gets handed to you again next time
the variant comes round, which is the bug that started all of this. Three
existing tests caught me when I tried it.

**`fsrsStateOf` gives up instead of throwing**

A record with difficulty still on the old 0 to 1 scale got as far as `nextState`
and blew up. The rejection check now matches exactly what `nextState` throws on,
so anything corrupt, hand-edited or half-migrated just reads as "never
reviewed". Losing one concept's history is annoying. Losing the session you're
in the middle of is worse.

## Tests

9 new, 574 up to 583. I checked three mutations. Break `revisionSuperseded` and
4 tests fail. Read the entry token from memory instead of disk and 1 fails. Put
`persist` back to a wholesale write and 2 fail.

That middle one was a real bug I wrote, not a hypothetical. My first version
read the token off `this.state` and compared it against disk, which meant any
write another tab had made _before_ this session started looked like a
supersede. A false positive there quietly stops recording reviews, which is
worse than the duplicate I was trying to prevent.

## What Copilot caught on PR #6

Copilot left two comments on the FSRS pull request. Both were worth acting on. I
reproduced each one before changing anything.

**`pruneLog` could hand back more records than the limit.** The per-concept
floor was an absolute veto, so if the floor ended up protecting more records
than the limit allowed, the drop loop ran out of records it was permitted to
drop and returned the log untouched. I reproduced it with 30 concepts of 4
records each. `pruneLog(records, 50, 20)` gave back all 120 and dropped nothing.
`appendReview` then goes and writes a log it has already been told won't fit. It
doesn't loop, but the write fails, and every append after it fails the same way.

So the floor is a preference now rather than a rule. Every record gets a tier,
either unprotected, inside the floor, or the concept's own most recent review.
Tier sorts first, ahead of provenance and age. The limit always gets met, and
the floor gives way in a sensible order instead of all at once. The thinking is
that if the log won't fit, the write fails and the learner loses the review they
just did. Keeping a rarely-reviewed concept's history is worth a lot, but it
isn't worth that.

This can't actually happen in the app. We have 23 concepts, so the floor tops
out at 460 protected records against a limit of 20,000, and you'd need a
thousand-concept catalog to hit it. But `limit` is a parameter on an exported
function, so anyone can reach it, and the docstring already promised the log
would come back under the limit.

The same comment caught a code comment of mine that said the opposite of the
code it sat above. It read "worst value last in this list, so pop from the end",
sitting over a sort that put the worst first and a loop that read front to back.
The code was fine. The comment had been wrong since I wrote it.

**`import.meta.dirname` in `fsrs-bundle.test.ts`.** Copilot said it "is not a
standard Node ESM feature and can be undefined in many Node/Vitest
environments". That isn't right. It's been standard since Node 20.11, CI runs
22, and the test passes. But we don't pin `engines` anywhere, so someone on 20.9
would get `undefined` and a crash at import time with nothing useful to go on.
`fileURLToPath(new URL("..", import.meta.url))` is one line and takes the Node
version out of the picture. Pinning `engines` properly is a separate job.

Three more mutations. Put the veto back and 3 of the new tests fail. Let
provenance sort ahead of tier and the existing rarely-reviewed-concept test
fails. Leave the trailing slash on `SRC` and the bundle test fails with
`ngine/fsrs-oracle.test.ts`.

## Deferred (session 10)

- **Still no e2e for any of this.** Playwright can run two contexts against one
  origin and would exercise the real `storage` event. For now the store tests
  are all we have.
- **Our save can still flatten another tab's drafts.** Same behaviour as
  before, except now it's commented rather than accidental. Fixing it properly
  means per-key deletion tombstones.
- **No `engines` in `package.json`.** CI says Node 22 and nothing else says
  anything. Worth pinning on its own rather than working around it per test.

# Session 11 — the end of a session (`feat/session-chain`, 2026-08-02)

The home card has said the same thing since it landed: due reviews first, then
one new concept, and that's the whole session. The app only did the first half.
Clearing the queue dropped you back on home, where the card was still there
telling you about a new concept and still wanting to be pressed.

## What changed

**The continue button knows where it's going** (`src/state/store.ts`)

`continueAfter` used to be two lines: another review if one is due, home
otherwise. It now asks `continueTarget()`, which returns one of `review`, `new`,
or `done`, and the label in `ResultsDock` reads the same call. That shape is
the point. The old label was computed separately from the action, so a button
that said "Done" and a click that went somewhere else were two independent
decisions that happened to agree. Now they can't disagree.

A review session that drains its queue continues into the concept the
prerequisite graph has cleared — the same one `planSession` put on the card.
Practice runs and first passes still end on home. They were never a planned
session, and routing a practice attempt into unrelated new material would be
the app deciding something the learner didn't ask for.

Lapses chain too. The review was still spent, and the outcome bar has already
said what the lapse cost. Ending the session there would make failing a review
quietly worth less than passing one.

**The label wraps** (`ui.btnWrapLabel`)

`button { white-space: nowrap }` is a global, and this label now carries a
concept title. At 320px "Learn map / forEach / reduce returns" sets the
button's width from the text and pushes its own end off the viewport. Same
class of bug as the two bars in the commit before this one.

## What the change cost the existing specs

Five browser specs pinned the old ending — four asserted `Done` and a return to
`/`, and the corrective-relearning one reached the clock controls by way of
home. All five were right about the old behaviour and had to be rewritten
rather than patched around.

They now go through `chainedNext()` in `e2e/helpers.ts`, which calls the app's
own `recommendedNext` instead of hard-coding `arrays`. A spec that names the
destination by hand is a spec that quietly stops meaning anything the next time
the curriculum or the prerequisite graph moves.

## New coverage (`e2e/session.spec.ts`)

Eight specs across the three engines, for the two surfaces that tell a
returning learner what to do next and had no browser coverage at all:

- all five of `planSession`'s kinds — first-run, reviews-and-new, reviews-only,
  new-only, caught-up — asserted through what the card actually renders, plus
  where its button goes
- the map's recommended-next block and its badge, checked to be one concept and
  the same one the card would open
- a locked node's `locked · finish X first`, and that the label goes away once
  X is done. Also that the node is still enabled: locked is a label here, not a
  barrier, and a spec that didn't say so would let someone "fix" that
- the whole session end to end: read the plan off the card, walk it, and land
  where step 2 said you would

`seedProgress` is new in the helpers. `seedReviewDue` seeds one concept, which
is all most specs need; these are about the shape of the whole curriculum.

## Tests

4 new store tests, 586 up to 590. 8 new browser specs, 84 up to 108 across
three engines.

Mutations: put `continueAfter` back to its old body and the chain test fails.
Change the map's locked wording and the locked spec fails. Weaken the
reviews-only copy to drop its reason and that spec fails. The five rewritten
specs were failing against this branch before they were rewritten, which is the
same evidence from the other direction.

## Deferred (session 11)

- **The card says "lesson ≈ 2 min" and nothing measures it.** It's an estimate
  someone typed. Harmless, but it's the only number on that card that isn't
  derived from anything.
- **Nothing chains past the new concept.** Finishing the lesson's first pass
  ends the session, which is right, but the session card doesn't know it just
  happened and won't say "that's today done" until the next load.

# Session 12 — prerendered heads (`feat/prerender-routes`, 2026-08-02)

Paste a CodeRetain lesson link into Slack and you get the home card. Every
link, every time. `src/lib/head.ts` has always set the right tags, but it sets
them from JavaScript, and an unfurler fetches the HTML and stops reading.

## What changed

**One renderer, two outputs** (`scripts/head-lib.ts`)

`metaFor` already knew every route's title, description, canonical and og
values. It just had no way to reach a file. `renderHead` turns a route into the
HTML block, and `scripts/prerender.ts` runs as `postbuild` and writes one
directory index per shareable route — 29: home, privacy, four tracks, 23
concepts.

Head only. The body stays the empty shell. Everything this app renders comes
out of a memory state in the reader's own localStorage, so a prerendered body
would be a picture of nobody's progress and would flash before the real one
replaced it.

**index.html is generated now too**

It was a hand-maintained copy of the home route's tags, and it had drifted: the
`description` said 102 graded items and the `og:description` and
`twitter:description` — the same sentence — said 100. The test that was
supposed to prevent exactly this asked whether `HOME_DESCRIPTION` appeared
_somewhere_ in the file. It did. In one of the three places.

The block now sits between sentinels and is compared against a fresh render
byte for byte. `npm run generate:counts` rewrites it, which is where it
belongs: the description quotes the counts, so the step that recomputes those
is the step that should be updating the sentence they appear in. `index.html`
went into `.prettierignore`, because prettier rewraps long attribute values
and the comparison is exact.

**`vite preview` had to learn what the hosts do**

Cloudflare Pages and Vercel both resolve `/javascript/closures` to
`javascript/closures/index.html`. `vite preview` only does that when the URL
carries a trailing slash; without one it hands the path to the SPA fallback —
which is the exact file the prerender exists to stop serving.

I found this because the first run of the new specs failed. That was luck. Had
they been written a shade less strictly they would have passed against a build
that still unfurled every URL as the home page, and the feature would have been
called done. `prerenderedRoutes` in `vite.config.ts` closes the gap, for the
same reason `previewDeployHeaders` sits next to it.

## Tests

Five new unit tests in `src/router/routes.test.ts` replacing the one spot check
that let the drift through, so 590 up to 594. 6 new browser specs in
`e2e/prerender.spec.ts`, 108 up to 126 across three engines.

The prerender specs use `request`, not `page`, deliberately. A browser would
boot the app and fix the head up, hiding the failure they cover.

Mutations: turn the `postbuild` step off and 3 browser specs fail. Put the
100-vs-102 drift back into `index.html` and 2 unit tests fail. One spec also
pins that a non-route still reaches the SPA fallback, and another that a
prerendered path carries the same CSP as the root — a new file at a new path
must not slip out from under the header rules.

## Deferred (session 12)

- **No share image.** `twitter:card` is `summary` because there is nothing to
  point `summary_large_image` at. That is a design job, not a build one.
- **The prerendered body is the SPA shell.** Fine for unfurlers, which read the
  head. A search crawler that doesn't execute JavaScript still sees an empty
  page, and the lessons are the only thing here worth indexing.
- **`SITE_ORIGIN` is a build-time constant** (`https://coderetain.dev`,
  overridable by env). A preview deployment therefore emits canonical URLs
  pointing at production, which is the right answer for canonical and the wrong
  one for `og:url` on a preview.

# Session 13 — release hygiene from the second comprehensive review (`claude/new-session-j8v0w7`, 2026-08-11)

The August 11 review was written against a ZIP snapshot older than `main`;
most of its Phase 0 list was already merged (skill-map focus #41, duration
claims #42, due-day streak #54, e2e in CI #58, generated README counts). This
session closed what actually remained in current source.

## What changed

**Tally listener origin check** (`src/components/EmailPrompt.tsx`)
The `message` handler accepted any frame whose string payload parsed to
`{ event: "Tally.FormSubmitted" }`. It now returns unless `e.origin` is
`https://tally.so`, so no other embedded content can mark the email prompt
complete.

**`new-only` session copy** (`src/components/home/TodaySession.tsx`)
"nothing to do is the system working" rendered beside a Start session button
offering a new concept — the copy contradicted the affordance next to it. The
`new-only` state now says "no reviews due — one new concept is ready when you
are"; the it's-working line is reserved for the genuinely caught-up state.
`e2e/session.spec.ts` pins the new wording.

**Raw FSRS difficulty out of the skill map** (`src/components/map/SkillMapDrawer.tsx`)
"difficulty 6.43" is implementation data that reads as a verdict about the
learner. The node line now shows stability only; difficulty stays in the
export and in the lapse debrief, where it names a change with a mechanism
attached rather than a standing score.

**Privacy doc parity** (`docs/PRIVACY.md`, `src/lib/privacy-doc.test.ts`)
The doc's event list had drifted seven events behind `EVENTS` (practice_run,
focus_track_set, cold_attempt_start/result, misconception_matched/practice,
review_superseded) and still said "hint usage" is never sent when the
assistance _tier_ is. Rewritten to match the in-app page, which renders the
array itself, and a new test fails the gate when an event name is missing
from the doc.

**Engines and audit** (`package.json`, `package-lock.json`)
`engines.node >= 22`, matching what CI already requires. `npm audit fix`
took dompurify 3.4.12 → 3.4.13, clearing the one production-reachable
advisory (GHSA-55q2-fjhq-7xh7, reached through posthog-js). Dev-tree audit
findings are Vite/Vitest tooling paths and stay a separate triage.

## Deferred (session 13)

- **Skill-map dialog focus management.** `role="dialog"` without moving focus
  in on open or restoring it on close. Real fix wants a focus trap and its
  own keyboard spec — a11y work, not copy.
- **Dev-dependency audit triage** (Vite/Vitest major lines) — its own branch,
  per the review's own advice.
- The review's assessment-validity program (Phase 1) is tracked in
  `docs/post-review-implementation-plan.md`, much of it already merged.

# Session 14 — persistence, shortcuts and sandbox gaps from a line-by-line review (`claude/nifty-tesla-o6g86e`, 2026-12-13)

The review came with patches. Each finding was checked against `main` @
44356ee before anything changed. Most held. Four didn't, and some of the
patches needed changing even where the finding was right.

## What changed

**A reset no longer writes an empty snapshot back** (`src/state/store.ts`)
`resetInMemory()` called `set()` without `persist = false`, so the wipe
re-created `coderetain-v1` straight away. Another open tab handling the
removal then read a present-but-empty snapshot, merged its own old progress
into it, and put that back on its next save. The reset now stays in memory,
the key stays absent until a real save, and a pending draft save is cancelled
so it can't undo that either. The tab adopting the reset writes nothing, as
its docstring always said.

**An import replaces disk instead of merging into it** (`src/state/store.ts`)
`importProgress()` saved through `mergedSnapshot()`, which folded the
pre-import snapshot back in: every concept the backup lacked, and every one
further along on disk, survived the restore. `set(patch, "replace")` saves
this tab's state as the whole truth, for this one call.

**Walks end when the learner leaves them** (`src/state/store.ts`)
`coldWalk` and `boundedWalk` outlived navigation, so a walk abandoned with esc
woke up on a later manual cold test in the same track, and a spent catch-up
cap ended a later standalone review after one item. Any navigation now ends
both; the walk's own steps go through `goToRoute` so they keep it.
`reviewNow` and the header's `startReviews` are outside any session and drop
the cap; the session's own continue goes through `nextReview`, which keeps it.
The "N of M" indicator also jumped ahead while the result of the concept just
passed was still on screen; it now waits for continue. The clamp at `m` stays
as pinned.

**A lesson example can't land on the next lesson** (`src/state/store.ts`)
`runExample()` had no run identity and `routePatch` didn't clear
`exampleRunning`, so a slow example (4s budget, cold chunk) disabled the next
lesson's Run button and then printed into it. Navigation now withdraws the
run at the runtime and drops its result.

**Timeout rows name the right budget** (`src/state/store.ts`)
"execution terminated at 2s" was hardcoded for react, vue and dom items too,
which get 4s.

**Intro passes don't move the streak** (`src/state/store.ts`)
`commitMem` ran `nextStreak` for intros as well as reviews. An intro is never
logged, so the missed-day check can't see it, but it still advanced
`streak.last`: finishing a new lesson on a day with a review due extended the
streak and hid the skipped review from the next day's check. Only reviews
count now, plus a learner's first-ever pass, which still starts the streak.

**Shortcuts ignore chords, IME and modals** (`src/hooks/useKeyboard.ts`)
Cmd/Ctrl+1–3 is the browser switching tabs, but the page still sees the
keydown, and it revealed hints on a live review — permanently, since the
reveal sets the logged assistance level. Cmd+M toggled the map. Bare
shortcuts now skip Ctrl/Cmd/Alt chords (AltGr excepted: some layouts type "?"
with it), composition keys, and Enter, hints and the map behind help or
settings. The skill map is a drawer beside the view, not a modal, so
Cmd+Enter and hints still work with it open. Enter on a `<summary>` toggles
it and nothing else. The handler is exported for its test.

**Import validation** (`src/state/persistence.ts`)
`reps`, `lapses` and `vNext` must be non-negative integers; a negative
`vNext` indexed no variant and crashed item lookup.

**Opting back in to analytics works** (`src/lib/analytics.ts`)
An opt-out before the idle load, or one that landed while posthog-js was in
flight, left nothing to opt back into: the load was never started, or was
cached as `null`. Opting in now starts a load when there isn't a live one.
A failed fetch is still not retried, as before.

**The editor fallback is per item** (`src/hooks/useCodeMirror.ts`)
One failed CodeMirror construction kept the textarea for the rest of the
session, because `Editor` isn't remounted between items. The failure is now
keyed to the item. The review's patch reset a boolean at the top of the
effect, which loses to a cached chunk: its `.then` microtask runs before the
reset re-renders the mount point, so `parent.current` is still null.

**Releasing the compiler worker answers what's in flight** (`src/sandbox/ts/adapter.ts`)
`release()` killed the worker but left pending requests to resolve at their
budget, misreported as a runaway compile.

**Shadowed network globals can't be restored** (all four hosts)
In a real worker, `fetch` and `indexedDB` are configurable prototype
properties, not own ones (checked in Chromium), so `delete self.fetch`
brought the real one back. The review's patch made self's shadow
non-configurable and non-writable. That closes `delete` but not a read off
`WorkerGlobalScope.prototype`, and non-writable makes `fetch = mock` throw.
Every prototype that owns one is now overwritten too, non-configurable but
writable.

**deepEq knows built-ins and cycles** (`src/sandbox/fw/harness.ts`, `src/sandbox/worker-src.ts`)
A Date, Set, Map, RegExp and `{}` have no own keys, so any two compared
equal: `new Set([1])` passed against `{}`. Cycles overflowed the stack. Both
copies now compare by type tag and contents, Sets and Maps in any order, and
treat a pair met again on the current path as a closed cycle. No shipped
item's outcome changed (selftest green).

**`public/_headers` matches `vercel.json`** (`public/_headers`)
`base-uri 'none'`, `child-src`, `X-Frame-Options: DENY` and the longer
Permissions-Policy were Vercel-only, so the preview server the e2e suite runs
against never sent them. The harness rule detaches the frame header and sets
SAMEORIGIN.

## Tests

New: `src/hooks/useKeyboard.test.ts`, `src/hooks/useCodeMirror.test.ts`,
`src/lib/analytics-optout.test.ts`, `src/sandbox/ts/client.test.ts`,
`src/deploy-headers.test.ts` (fails the gate when the two header files drift
again). Extended: store multitab (two real stores across a reset, import
replacing disk), test walk, run guard, session (streak), persistence,
hardening, dom adapter, harness parity.

e2e on chromium: 111 passed, 1 skipped. Two specs needed changes, both
because they pinned the write-back: `import-export` now expects no snapshot
after a reset, and the seed helpers in `e2e/helpers.ts` skip storage that has
a log tombstone. Without that, the next `page.goto` after a reset re-seeded
the very record the spec had just erased, which read as a resurrection.
Firefox and WebKit were not run here (no browsers in the container).

## Not taken

- **DOM loop-guard hardening.** The bypasses are a learner freezing their own
  tab, and the patch's `__crCheck` is defeated by `const __crCheck = () => {}`
  in the submission, the same way `const Date = …` defeats the current guard.
  An in-realm cooperative guard can't be tamper-proof; only isolation is.
- **Vue `:class`/`:style` normalization.** Vue's `createVNode` already
  normalizes both before `patchProp` sees them (checked against
  @vue/runtime-core: an object class arrives as `"a c d"`, a style array as
  one merged object).
- **CodeMirror dispatch on a destroyed view.** `EditorView.update` returns
  early once destroyed, so the late diagnostics draw is a no-op.
- **`[role="radio"]`, `[role="link"]`, `[role="menuitem"]`, `select` in the
  Enter exclusions.** Every radio here is a `<button>`, already excluded, and
  none of the others exist.
- **The `.js`/`.html` split of `/dom-harness-*` and mid-string wildcards in
  `vite.config.ts`.** CSP on a classic script response is ignored, so the
  split changes nothing, and how Cloudflare Pages and Netlify match a
  mid-string `*` wasn't verifiable here.
- **Tightening `asOpenItem`.** `validOpenRecord` already rejects a record
  whose item doesn't exist before `asOpenItem` sees it.
- **Sandboxing the dom harness iframe.** Agreed with the review: an opaque
  origin breaks `script-src 'self'` and the origin checks. That's a separate
  origin's worth of work.

## Deferred (session 14)

- **Cross-tab import.** An import replaces disk here, but another open tab
  still merges its old state into the imported snapshot on the storage event,
  because the snapshot has no epoch to say "replaced". The log already has
  one. Fixing it is a schema change; it belongs with v7.
- **Dom budget mismatch.** The per-check deadline is 4s while the iframe
  watchdog is 4s for the whole run, so a sync loop starting late can hold the
  main thread to about 8s.
- **Firefox and WebKit e2e** for this branch: CI's e2e workflow, or a machine
  with the browsers.

# Session 15 — gaps left in the files session 14 touched

A second review of session 14's files. Four findings held up; each has a test
that failed before its fix.

- **Opting back in under Do Not Track.** `setOptOut(false)` went straight to
  `load()`, which hands back the cached client once one has loaded, so it
  called `opt_in_capturing()` even with Do Not Track set. It now checks
  `isEnabled()` first.
- **The walk indicator's total.** A concept that unlocked mid-walk clamped the
  position to the frozen total, so a fifth item read "4 of 4". The total now
  grows to the position. The test that pinned the clamp now expects "5 of 5",
  which is what its own name asks for.
- **Walks outliving a new task.** `practiceRun` left a test walk running, so a
  later cold attempt in the same track showed its stale indicator.
  `practiceRun`, `reviewNow` and `startReviews` now end both walks, not only
  the catch-up one.
- **A focused `select`** counts as typing for the bare-key shortcuts, so
  type-ahead and Escape inside one stay with the control. None ship yet; this
  is the guard for the first.

Not taken, and why, is unchanged from session 14: the CodeMirror destroyed-view
dispatch, Vue's class and style normalization, and the `asOpenItem` checks.
The cross-tab import epoch and the dom loop-guard budget are still deferred.

# Session 16 — the import epoch, and what was left of the review patches

The same review came back as six patches. Three of them had something left in
them once checked against main; each has a test that failed first.

- **An import in one tab, merged away by another.** Session 14's deferral. The
  snapshot now carries an optional `epoch`, the snapshot's counterpart of the
  log's: only an import sets one, every save carries it forward, and a tab
  that finds a different one on disk than it read is holding progress from
  before a restore it never saw. It adopts disk whole, in memory only, the way
  it adopts a reset, on the storage event or on foreground. A tab that saves
  before it hears writes nothing and adopts once the saving action has
  finished; a tab with nothing saved yet just joins. The field is optional,
  so v6 stands: older snapshots load and merge exactly as they did, and the
  backup file leaves it out, since it only orders writes inside one browser.
  The patch as sent had two holes, each now pinned by a test that fails with
  it put back: its save path wrote disk back without adopting it, so every
  later save in that tab discarded its own work, and its quiet join never
  recorded the epoch, so the joining tab's next save read as stale.
- **Open-item counters.** `variantIdx`, `hintTier` and `attempts` must be
  non-negative integers, `itemVersion` one or more, and a revision's `reps`
  and `vNext` integers. Session 14 passed on this because a missing item is
  already rejected, but a hand-edited backup can carry a hint tier of -1 or
  1.5, and the ladder offers the next hint where `hintTier === i`, so the
  reveal button never shows. A memory record's `dueAt` now has to be finite
  too: JSON has no Infinity, but `1e400` parses to it.
- **Null style entries in the Vue renderer.** Vue normalizes `:style` before
  `patchProp`, as session 14 found, but leaves null and undefined entries in
  the object: its DOM renderer is what drops them. The test renderer printed
  `color: null`. It drops them now. Class needs nothing: an object or array
  arrives as a string, and an empty one prints `class=""`, which is what the
  DOM has too.

Not taken:

- **Diagnostics on a destroyed view, `posthog-js` under Do Not Track, walk
  progress, ending walks, `select` as typing.** The first is a no-op in
  CodeMirror 6.43 (`update` returns early once destroyed); the rest merged in
  session 15.
- **`[role="radio"]` and `[contenteditable=""]` in the keyboard guards.** Every
  radio here is still a `<button>`, and the only editable content is the
  editor, which is already excluded.
- **DOM loop-guard hardening.** Unchanged from session 14: an in-realm guard
  can be shadowed by the submission it guards, `__crCheck` as much as `Date`.
  The patch also leaves the real gap, the budget mismatch, where it was.

Still deferred: the dom budget mismatch.

# Session 17 — a product review: leaked answers, a grading hole, TypeScript claims

Each claim was checked against the code and the shipped compiler first.

- **Items that gave away their own answer.** Stub comments diagnosed the bug
  on the line that held it, and many variant and checkpoint titles and briefs
  named the cause, the fix or the output. The diagnosing comments are gone, and
  the leaking briefs and titles were rewritten to state behavior (editorial
  standard §4). Ordinary `intro` briefs may still name the approach, as §4
  allows. Six predicts changed version (`v-ref.v1`, `v-flush.v1`, `v-deep.v1`,
  `v-deep.v3`, `r-stale.v3`, `t-structural.v1`): a line
  they log gave the answer away, so their expected output moved. Every other
  stub runs the same code, so a saved draft still means what it did.
- **`diagnostic` checks passed on somebody else's error.** Any TS2345 in the
  file passed `t-exhaust.v4` with the bug untouched. A check now names the
  message as well as the code, and every error in the file has to match it.
- **TypeScript claims.** `t-exhaust.v3` said a `: number` switch with a missing
  case compiles; it is TS2366. `t-union.v3` and `t-exhaust.v1` misreported what
  the checker infers or refuses. The `t-exhaust` lesson had the `never`
  assignability rule backwards. `ts-checkpoint.intro` told the learner to read
  test failures that cannot appear, because its stub does not compile.
- **Interface.** The example box names the right file per runtime. "Pass — felt
  hard" graded Good, so it now reads "Pass". Seven pairs of duplicate topics
  merged.

Not taken:

- **`strict` with `strict-mode`, `reactive` with `reactivity`.** Different
  things: a compiler flag and a language mode, an API and an idea. Relabelled.
- **DOM loop-guard hardening.** Unchanged from sessions 14 and 16.
- **The harness's 30ms flush.** It mirrors the worker-js contract and lets
  timers in an example land; removing it changes what a run can observe.

Still open: `inferred-type` checks compare the printed type, so renaming a
parameter fails a correct answer.
