# Runtime completion plan

**HISTORICAL — not the plan to execute.** Phase A (the eleven React/Vue
migrations) and Phase B (the `dom` runtime) shipped. Phase C — the DOM, CSS and
a11y tracks in §4 — is **superseded** by
[`post-review-implementation-plan.md`](./post-review-implementation-plan.md),
which is the one authoritative plan; its D14 and D15 settle the CSS and a11y
slates, and its PR l reconciles the track specs before any Phase C content is
authored. Do not start a track from §4.

What survives: **§7, the runtime decision index, is still binding** for runtime
architecture — termination, worker boundaries, CSP, the calibration contract for
`dom` content. §2.1's authoring recipe is still the recipe. Everything else here
describes a build that already happened, and the counts and repo state it quotes
are frozen at the time of writing.

Drafted 2026-08-03 for the next build session. Covers the three open engineering
items in TODO.md: (A) migrate the remaining eleven React/Vue concepts onto the
real runtimes, (B) the `dom` runtime, (C) the DOM/CSS/a11y tracks. Every
architectural decision below is **made** — execute it, don't relitigate it. If
reality contradicts a decision (an API doesn't exist, a test can't be written as
specified), stop, record the contradiction in §8 of this file, and surface it
rather than improvising a different architecture.

Read before starting, in this order: `AGENTS.md` (gate, branching, style),
`docs/SANDBOX.md` (runtime table and enforcement claims), `docs/decisions.md`
(especially item-mix bands, debrief calibration, compare rules),
`src/sandbox/runtime.ts`, `src/sandbox/fw/{adapter,harness,react,vue,run}.ts`,
and in `src/content/tracks/react.ts` the migrated exemplar concepts `r-stale`
and `r-deps` plus commit `1fa04f9` (the r-deps migration — the recipe below is
extracted from it). In `src/content/tracks/vue.ts`, `v-ref` is the migrated
Vue exemplar.

## 0. Non-negotiables (apply to all phases)

- One concept or one infrastructure change per branch, per AGENTS.md naming
  (`content/…` for track files, `feat/…` for the dom runtime). Never commit
  code to `main`. Full gate green before merge:
  `npx vitest run && npx tsc --noEmit && npx tsc -p e2e/tsconfig.json --noEmit && npm run lint && npm run build`.
- `npm run test:e2e` (all three engines) before merging every branch in this
  plan. Content migration changes draft behavior (version bumps) and runtime
  behavior; the dom runtime changes CSP and workers. Both are exactly the
  categories AGENTS.md says the browser suite exists for.
- Calibration is the product. Every stub fails, every solution passes, every
  predict's expected output is what real execution prints, every debrief passes
  the item's own suite, every compare side's `throws` matches reality. The
  selftest enforces this for `worker-js`/`typescript`/`react`/`vue`; §3.7
  defines where the truth lives for `dom`.
- Item kinds never change during migration. The mix bands in
  `src/content/meta.test.ts` (25/25/25/15/10, ±5pp/±3pp) are calibrated to the
  current kind assignments; a migration that flips a `cloze` to a `write`
  breaks a band and is scope creep. Bands are widened only as a named decision
  in `docs/decisions.md`, never to make a diff fit.
- Version bumps: bump `version` on every editor or predict item whose stub,
  solution, tests, code, or expected output changed — that is nearly every item
  in Phase A. A compare item bumps only if its options or side code's _claims_
  change; renaming an identifier to dodge global shadowing does not bump it
  (precedent: `r-deps.v3` in commit `1fa04f9`).
- Commit messages: plain imperative prose about the why, matching the existing
  history. No attribution trailers, no emoji.
- After content changes run `npm run generate:counts` and commit the result;
  `counts.generated.test.ts` and `routes.test.ts` compare byte-for-byte.

## 1. State of the world

- Grading flows through `RuntimeAdapter` (`src/sandbox/runtime.ts`):
  `prepare()`, `execute(code, spec, signal) → RunResult` (never rejects),
  `dispose()`. A concept's `meta.runtime` names its adapter. Budgets live in
  `RUNTIME_BUDGET_MS` (2000 for worker-js/typescript, 4000 for react/vue).
- The framework runtimes: `FrameworkAdapter` (host) composes an optional
  transpile step (React: JSX via the shared TS compiler worker; Vue: none) in
  front of `runInFreshWorker` — one Vite-bundled module worker per run
  (`fw-worker-<hash>.js`), terminated on every exit path. The pure core
  `runFramework` (`src/sandbox/fw/run.ts`) is worker-free so vitest calibrates
  framework content in-process against the real packages.
- Injected globals the learner's code and tests see:
  - react: `React`, `render(what, props?) → ReactHandle` (`text() json() act(fn)
update(what, props?) unmount() find(type) findAll(type) root`), `act`.
    `render` accepts an element (`render(<Panel />)`) or a component plus props
    (`render(Profile, props)`); `update` is a real parent-driven re-render.
  - vue: `Vue`, `mount(component, props?) → VueHandle` (`html() text()
unmount() vm`), and ~45 named APIs (`ref`, `reactive`, `computed`, `watch`,
    `watchEffect`, `nextTick`, `h`, `shallowRef`, `toRefs`, `triggerRef`,
    lifecycle hooks, …) — the list is `API` in `src/sandbox/fw/vue.ts`, guarded
    by `missingApi()`. Templates compile through the real `@vue/compiler-dom`.
- The harness (`src/sandbox/fw/harness.ts`) is a TS port of `WORKER_SRC`,
  pinned by `harness.test.ts` — log formatting and assertion strings must match
  the JS sandbox exactly. Change one, change both.
- Eleven concepts still carry embedded models: React `r-batch r-ref r-cleanup
r-memo react-checkpoint` (the `mini()` builder, `MINI_*` consts, react.ts
  lines ~27–107); Vue `v-destructure v-computed v-watch v-deep v-flush
vue-checkpoint` (`V_CORE/V_REF/V_REACTIVE/V_EFFECT/V_WATCH/V_BATCHED/
V_COMPUTED/V_QUEUE`, `H_*` assemblies, vue.ts lines ~19–135). Models retire
  with the last concept that uses them, not before.
- Lesson `run`/`reveal` blocks and the concept `example` execute on the
  concept's runtime once `meta.runtime` flips (see `snippetRuntime`), and the
  selftest calibrates them. Framework-API claims that can't execute (e.g. Vue's
  `defineProps` compiler behavior — no SFC compiler in the worker) stay as
  annotated `code` blocks per the discipline in `docs/decisions.md`.
- e2e `framework-runtimes.spec.ts` already proves both runtimes in real
  browsers (eval-scoped worker headers, JSX transpile + real React grading,
  real Vue with no compiler chunk).
- **In-flight worktree state (2026-08-03):** an uncommitted ~91-file sweep —
  prettier pinned to 3.9.5, a `format:check` script, `.prettierignore` extended
  to cover generated files and the authored track files, plus the reformat
  itself. First act of the next session: `git status && git diff --stat`. If
  the sweep is still uncommitted and the full gate passes with it, land it as
  `chore/prettier-pin-and-sweep` before any Phase A branch; if the gate fails,
  stash it, note it here, and tell Randall. Do not interleave it with content
  work.

## 2. Phase A — migrate the eleven concepts

### 2.1 The recipe (extracted from r-stale, r-deps, v-ref)

Per concept, on its own `content/<concept-id>-runtime` branch:

1. Flip `meta.runtime` to `'react'` / `'vue'`.
2. Delete the embedded model block from every stub, solution, predict, compare
   side, example, and lesson snippet of that concept.
3. Rewrite components the way the framework is written: JSX for React (the
   compiler chunk transpiles it), `template:`/`h()` + Composition API for Vue.
   A real component returns markup — tests may not reach into a returned
   object the way the models allowed. Assert through `text()`, `find(...).props`,
   `html()`, spies.
4. Ship each item's test double and mounter as a `// … Do not edit.` block in
   the stub (precedent: `SYNC_API`, `SAVE_API`, `WATCH_MOUNT`, `TICKER`,
   `REGISTRY` in react.ts). Drive updates with **props, not rebuilt state
   setters**: the mounter renders with initial props and returns
   `send(patch)` → re-render with patched props. This said "which slot moved"
   in one line on r-deps and it generalizes.
5. Vue mounters: the binding has no `update()`. The pattern is a reactive props
   bag driven through a parent render function:

   ```js
   const mountX = (spy) => {
     const props = reactive({ spy, id: "a", n: 0 });
     const r = mount({ render: () => h(X, { ...props }) });
     return {
       r,
       async send(patch) {
         Object.assign(props, patch);
         await nextTick();
       },
     };
   };
   ```

   The spread inside the parent's render is what registers the dependency on
   every key. Where an item's story is setup state rather than props, expose
   refs from `setup` and drive them through `r.vm` + `await nextTick()`.

6. Re-derive — never port — every predict's `expected`, every reveal's output,
   every test's asserted values, from real execution. The selftest is the
   check, but derive by running, not by editing until green: where the model
   and the framework disagree, the framework's answer may reveal the item now
   teaches something subtly different, and the prose must move with it.
7. Bump `version` per §0. Update the item's `paras` where they described the
   model ("this runs on real React…" phrasing exists on migrated items).
8. Scan for learner-visible identifiers that shadow injected globals —
   `render`, `act`, `mount`, `ref`, `computed`, `watch`, `h` as loop counters
   or locals. Legal, but no longer reads as one thing; rename (precedent:
   `render` → `pass` in r-deps.v3).
9. Lesson body: convert executable snippets to the framework idiom; verify
   every annotated `code` block's claims against the real framework while
   you're there; keep non-executable claims annotated, not `run`/`reveal`.
10. `npm run generate:counts`; full gate; full e2e; merge ff; delete branch;
    tick nothing in TODO until the whole phase's line can be updated honestly.

### 2.2 Per-concept worksheets — known hazards, decided handling

Order is fixed: React `r-batch → r-ref → r-cleanup → r-memo →
react-checkpoint`, then Vue `v-destructure → v-computed → v-watch → v-deep →
v-flush → vue-checkpoint`. Checkpoints last in each track because they reuse
the patterns the four/five before them establish.

**r-batch (queued state updates).** The mini model did **not** model React's
same-value bail-out (`Object.is` in `setState`) — its own header says so. Real
React does. Any item whose render counts or effect firings follow a
`setState`-to-equal-value will change verdicts. Re-derive every count. Count
renders with a do-not-edit spy (`let renders = 0` module-scope, incremented in
the component body, exposed via the mounter) — not with logs inside effects,
which measure something else. Real batching: all updates inside one `act()` or
handler collapse to one render; updater functions fold in order. The model's
`act` approximated this; verify, don't assume.

**r-ref (useRef vs useState).** Mutating `.current` schedules nothing — same
in both worlds, low drift risk. The bail-out hazard applies to any item that
pairs a ref write with a same-value `setState` to "prove" no render happened;
re-derive. Check for `render`-named locals.

**r-cleanup (effect cleanup ordering).** Real ordering within one component
matches the model (all due cleanups in hook order, then setups in hook order;
unmount runs cleanups in hook order via `handle.unmount()`). Across a
parent/child tree the model had no opinion — if any item mounts nested
components, the real order is child effects before parent; re-derive or keep
items single-component. `TICKER` / `REGISTRY` doubles already exist for the
react runtime — reuse them rather than authoring new spies.

**r-memo (useMemo & referential identity).** Test renderer without StrictMode
→ no double-invoke noise; recompute rules match the model. Identity assertions
via a do-not-edit spy that collects the memoized reference each render and
asserts `Object.is` across renders. Bail-out hazard applies here too.

**react-checkpoint (hooks under one roof).** Migrate only after the four
above so its items compose their final patterns and doubles. Every item stays
`cumulative` (bucket is by concept — no mix impact). **Retire with this
branch:** delete `mini()` and all `MINI_*` consts, rewrite the react.ts file
header (lines about concepts "still on worker-js"), and update the migration
paragraph in `docs/SANDBOX.md`.

**v-destructure (destructuring kills reactivity).** Real `reactive()` +
`toRefs` — the claims survive, the harness goes. The lesson's Vue 3.5
`defineProps` carve-out cannot execute in runtime-core (compiler-only
behavior): keep annotated. The "dead computed" pitfall: real Vue `computed`
over a destructured primitive evaluates once and never updates — verify the
exact observable (evaluation count via counting getter inside the source).

**v-computed (lazy and cached).** Two real-Vue behaviors the minis fudged:
evaluation is lazy (first `.value` read, not creation) and — since Vue 3.4 —
a computed only notifies dependents when its value actually **changed**
(recompute that returns an equal value triggers nothing downstream). Any item
counting downstream effect runs after a same-value recompute changes verdicts.
Re-derive all counts with counting getters.

**v-watch (watch vs watchEffect).** Default flush is `'pre'` — assertions
after a write must `await nextTick()`, or the item opts into
`{ flush: 'sync' }` where the write itself is the story (the vue.ts header
already blesses this). `watch` on a reactive object source is deep by default;
on a getter it's shallow unless `{ deep: true }`. `immediate` fires the
callback with `undefined` old value. Each item picks one of these mechanics —
keep the pick explicit in the prose.

**v-deep (deep vs shallow reactivity).** Real `reactive` converts nested
objects lazily on read — internal proxy counts are not observable; assert
behavior (does the effect re-run) not mechanism. `shallowRef` +
`triggerRef` are in the injected API. `isReactive` available for asserting
conversion claims.

**v-flush (effects flush on the microtask).** The concept whose whole point
the sync minis could not host — `H_BATCHED` modeled it; now it's real.
Predicts interleave `console.log` with `await nextTick()`; re-derive every
sequence exactly (dedup of queued jobs, flush order, `nextTick` resolving
after the flush). This is the highest-drift concept in the phase: expect every
expected-output array to change at least subtly.

**vue-checkpoint (reactivity end to end).** Last. **Retire with this branch:**
all `V_*` and `H_*` consts, vue.ts header rewrite, `docs/SANDBOX.md`
migration paragraph (now fully historical — rewrite the runtime table's
migration note to past tense), and update the TODO.md line for the migration
item.

### 2.3 Phase A definition of done

All eleven concepts on `meta.runtime: 'react' | 'vue'`; zero occurrences of
`mini(` or `V_CORE` in `src/content/`; selftest green (which now proves every
one of these items against the real frameworks); mix bands untouched; full
gate + full e2e green on every branch; SANDBOX.md and both track headers
truthful again; TODO.md migration item ticked with a one-line summary in the
established style.

## 3. Phase B — the `dom` runtime

One branch: `feat/dom-runtime`. No content ships with it; Phase C consumes it.

### 3.1 Architecture (decided)

A hidden **same-origin iframe** loading a Vite-built harness page at
`/dom-harness-<hash>.html`, fresh per run, removed on every exit path. Not a
worker (no DOM), not jsdom/linkedom (a model again — rejected on the project's
core principle), not a sandboxed-opaque-origin iframe (`'self'` script-src and
the hashed chunk stop working under an opaque origin). The CSP boundary is the
harness page's **own response headers**, exactly the precedent
`/sandbox-worker.js` set.

The iframe is positioned off-viewport at a fixed 800×600 layout size inside an
`aria-hidden` container — **not** `display:none`, because real layout is the
entire reason this runtime exists (`getComputedStyle`, offset metrics, flex/
grid resolution). Focus assertions read the iframe's own
`document.activeElement`; OS-level focus stays with the app and items must not
assert on `:focus-visible` paint, only on document focus state.

### 3.2 Termination (decided — the one real design problem)

A same-origin iframe shares the main thread; `worker.terminate()` has no
equivalent, and a parent watchdog timer cannot fire while a synchronous loop
spins. Three layers, all shipped together:

1. **Loop-guard instrumentation at transpile time.** All dom-runtime code
   (submissions _and_ check bodies) routes through the existing TS compiler
   worker with a new flag on the transpile request; a custom transformer
   injects a deadline check into every loop body and function preamble:
   `if (__crDeadline && Date.now() > __crDeadline) throw new RangeError("execution terminated at 4s")`.
   The harness sets `__crDeadline = Date.now() + budget` before invoking. This
   is auditable, unit-testable in-process (the transpile path already runs in
   vitest), and changes semantics only for code that was already dead.
2. **Parent watchdog** at `RUNTIME_BUDGET_MS.dom = 4000` for async runaways
   (timer/promise storms), resolving `{ timeout: true }` and removing the
   iframe.
3. **Removal on every exit path** — timeout, error, abort signal, clean reply —
   the `finish()` discipline copied from `runInFreshWorker`.

Document all three in SANDBOX.md's Enforced table with the honest caveat: the
sync-loop guarantee is the transformer, not preemption. Add deploy-check items
mirroring the worker ones (`while(true){}` in a dom item → "execution
terminated at 4s", page responsive).

### 3.3 Types and files (decided)

- `src/types.ts`: `RuntimeId` gains `'dom'`. No other schema change — the
  protocol was designed for this (`runtime.ts` header says so).
- `src/sandbox/runtime.ts`: `RUNTIME_BUDGET_MS.dom = 4000`;
  `snippetRuntime('dom') === 'dom'` (a DOM lesson demonstrates the DOM).
- `src/sandbox/dom/protocol.ts`: `DomPayload = { mode: 'exec' | 'tests';
code: string; tests: NamedTest[] }` — the fw shape minus `framework`.
- `src/sandbox/dom/binding.ts`: the harness-page binding. Injected globals,
  kept deliberately tiny:
  - `root` — a fresh `<div>` in the page body per invoke; `reset()` empties
    the body and removes any stylesheets a previous check injected.
  - `css(text)` — appends a `<style>` scoped to the run; removed by reset.
  - `tick()` — `await` two rAFs + a macrotask, the layout-and-paint sibling of
    the fw harness's `flush()`.
  - `axe(target?, ruleIds?)` — runs axe-core, resolves a normalized violations
    array `[{ id, impact, nodes }]`.
  - `nameOf(el)` / `roleOf(el)` — `dom-accessibility-api`'s computed
    accessible name/role. Never a homemade algorithm (TODO's own words).
  - The page's real `document`/`window` are simply present — learner code runs
    in the iframe; the binding adds vocabulary, it doesn't wrap the platform.
- `src/sandbox/dom/harness-page.ts`: iframe-side entry. Imports `runHarness` +
  `mkConsole` etc. from `../fw/harness` (it's a module — reuse, not a third
  port; the port-vs-reuse constraint was specific to the ES5 `WORKER_SRC`).
  Listens for `DomPayload` via postMessage with origin checks, replies
  `RunResult`. Static imports only (axe-core, dom-accessibility-api) — the
  page CSP forbids fetching a second chunk, same single-file discipline as
  fw-worker.
- `src/sandbox/dom/adapter.ts`: `DomAdapter implements RuntimeAdapter` —
  compose transpile-with-loop-guard (shared TS client, like react's) in front
  of `runInFreshIframe`; `prepare()` warms the compiler chunk and does one
  create-message-destroy iframe cycle; syntax errors refuse with diagnostics
  and "not run" rows exactly as `FrameworkAdapter.refuse` does (extract or
  mirror — prefer extracting the shared helper).
- `vite.config.ts`: a plugin in the `sandboxWorkerFile` family emits
  `dom-harness-<hash>.html` at the root wrapping the hashed module script.
- Store wiring: wherever `makeBrowserFrameworkRuntime` is registered by
  runtime id, add the dom adapter behind the same dynamic-import seam.

### 3.4 CSP and headers (decided)

- `public/_headers` and `vercel.json`, new path family `/dom-harness-*`:
  `default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'`
  (grading runs on `new Function`; `css()` injects styles), plus the same
  network-global shadowing inside the page script as the workers.
- Page policy: add `frame-src 'self'` (currently absent — verify) and confirm
  `frame-ancestors` on the harness path allows same-origin embedding.
- Extend `e2e/sandbox-csp.spec.ts` to assert the new family's headers on all
  engines, and immutable caching (`/dom-harness-*` joins the hashed-family
  cache rules).

### 3.5 Calibration for dom content (decided)

The selftest cannot host this runtime: node has no real layout, and jsdom
would calibrate content against a model while production grades against the
real thing — the exact drift this project exists to refuse. So **the
calibration truth for `dom` items lives in the browser**: a new
`e2e/dom-calibration.spec.ts` iterates every dom-runtime concept's items
through the real harness page (stub fails / solution passes / debrief passes /
predict output matches / compare sides match `throws`), all three engines. The
vitest selftest skips `dom` with a pointed comment naming this file. AGENTS.md
gains one line: dom-track content edits require running the dom-calibration
spec (`npm run test:e2e -- dom-calibration` while authoring, full suite before
merge). Adapter host logic (budget, abort, refuse-on-diagnostics, iframe
removal) still gets ordinary vitest coverage with a faked runner, like
`runtime.test.ts` does today.

### 3.6 Phase B definition of done

Adapter + harness page shipped and wired; loop-guard transformer unit-tested;
`hardening`-equivalent test for the page's shadowed globals; CSP families
asserted in e2e; `framework-runtimes.spec.ts` sibling spec proving a dom run
in real browsers (fetch-on-demand, headers, a graded run, the `while(true)`
termination, layout honesty: an item asserting `getComputedStyle` resolves a
real value); SANDBOX.md runtime table row + enforcement rows + deploy
checklist updated; `docs/decisions.md` entries written for: iframe-not-worker,
loop-guard-not-preemption, e2e-as-calibration-truth. No content ships.

## 4. Phase C — DOM, CSS, a11y tracks

> **Slates superseded. Do not author from this section.** The concept lists
> below are a draft from 2026-08-03 and `docs/course-structure-spec.md` §8
> drafted a different one. `docs/curriculum-roadmap.md` reconciles them and is
> now the only file with authority over what comes next; the slates themselves
> were settled by D14 (CSS) and D15 (a11y) in
> [`post-review-implementation-plan.md`](./post-review-implementation-plan.md),
> and that plan's PR l gates any authoring. What still stands here, and is
> carried into the roadmap, is everything about how these tracks are GRADED:
> the dom harness, the axe vocabulary, the 800x600 viewport, and
> dom-calibration in place of the selftest.

Post-launch scope, after Phase B merges. Three tracks, each its own sequence of
`content/` branches (one concept per branch, same as Phase A), each mirroring
the js track's shape: six concepts plus a cumulative checkpoint, mix bands
enforced automatically per track by `meta.test.ts`, prerequisites within
track.

Mechanics that are already free: `TrackId` union + `TRACKS` metadata entry per
track (home cards, map, session planner, prerender routes all derive from
`CONCEPTS`/`TRACKS` — verify `scripts/prerender.ts` derivation on the first
track branch; route count grows and `generate:counts` regenerates the head).

Concept slates — **dom track is fixed; css/a11y are drafted, reconfirm with
Randall before authoring each**:

- `dom` track: selection & traversal (`querySelector`/`closest`/`matches`);
  events (bubble/capture/delegation, `preventDefault` vs `stopPropagation`);
  mutation & batching (fragments, reflow reads-then-writes); forms &
  `FormData`; focus management (`tabindex`, roving focus, `activeElement`);
  observers (`MutationObserver`/`IntersectionObserver` basics — only if
  honestly assertable in the harness; swap for a `dataset`/attributes concept
  if flaky); checkpoint.
- `css` track (draft): specificity & the cascade (incl. `@layer`); box model &
  sizing (`box-sizing`, min/max clamps); flexbox resolution; grid placement;
  stacking contexts & `z-index`; custom properties & inheritance; checkpoint.
  Every claim asserts through `getComputedStyle`/layout metrics in the 800×600
  harness viewport — pin that size in the items' prose where it matters.
- `a11y` track (draft): roles & accessible names (`roleOf`/`nameOf`);
  keyboard order & `tabindex`; ARIA states (`aria-expanded`/`pressed`/
  `checked`); form labeling; live regions (attribute/DOM assertions, not
  announcement simulation); `axe()` audits as the checking vocabulary;
  checkpoint. Pin the axe-core version exactly in package.json and note in
  decisions.md that axe upgrades are calibration events (verdicts can change).

Per-concept DoD is Phase A's §2.3 with dom-calibration in place of selftest.

## 5. Sequencing and branch map

Strictly serial, one PR each, ff-merge to main, delete branch, push:

0. `chore/prettier-pin-and-sweep` — land or stash the in-flight worktree (§1).
   1–5. `content/r-batch-runtime`, `content/r-ref-runtime`,
   `content/r-cleanup-runtime`, `content/r-memo-runtime`,
   `content/react-checkpoint-runtime` (retires mini()).
   6–11. `content/v-destructure-runtime`, `content/v-computed-runtime`,
   `content/v-watch-runtime`, `content/v-deep-runtime`,
   `content/v-flush-runtime`, `content/vue-checkpoint-runtime` (retires V_*).
1. `feat/dom-runtime`.
   13+. Phase C content branches, dom track first.

Rationale: A first because it's pure risk-retirement with a proven recipe and
it unblocks deleting two models; B is independent but shares docs/CSP files —
serializing avoids merge friction; C consumes B.

## 6. Per-branch definition of done (checklist)

- [ ] Full gate green (vitest, tsc, e2e tsc, lint, build)
- [ ] Full `npm run test:e2e`, three engines, green
- [ ] Selftest (or dom-calibration) proves every touched item honestly
- [ ] Versions bumped per §0; kinds unchanged; mix bands untouched
- [ ] `npm run generate:counts` run and committed if content changed
- [ ] Docs truthful: SANDBOX.md / track headers / decisions.md as specified
- [ ] Commit prose per AGENTS.md; merged ff; branch deleted; main pushed

## 7. Decision index (do not relitigate)

1. Migration order: React then Vue, checkpoints last (§2.2).
2. Props-driven mounters with `send(patch)`; Vue via reactive-props parent
   wrapper + `nextTick` (§2.1.4–5).
3. Kinds and mix bands frozen through migration (§0).
4. Version-bump rule incl. compare-item exception (§0).
5. Re-derive all expected outputs from real execution; the same-value
   bail-outs (React setState, Vue 3.4 computed) are expected verdict-changers
   (§2.2).
6. dom = same-origin iframe + own-response-header CSP; jsdom rejected (§3.1).
7. Termination = loop-guard transformer + watchdog + removal; documented as
   such, no preemption claim (§3.2).
8. dom calibration truth lives in e2e, not a jsdom selftest (§3.5).
9. a11y vocabulary = axe-core + dom-accessibility-api, versions pinned;
   never homemade name/role computation (§3.3, §4).
10. dom budget 4000ms; snippets run on `dom` (§3.3).
11. Track shape: 6 + checkpoint, prereqs in-track, bands auto-apply (§4).
12. Serial branch order (§5). Parallel worktrees are not worth the docs/CSP
    merge friction here.

## 8. Contradictions found during execution

(Record here and stop rather than improvising: what was specified, what
reality said, smallest honest deviation taken or proposed.)

**Step 0 was already done (2026-08-04).** §1 describes the prettier sweep as
uncommitted. It had already landed in `b8f7aa4`, `a074a04` and `f4c8b7c`; the
working tree was clean apart from this file, which was untracked. Landed this
file as a docs commit on `main` and went straight to Phase A. Nothing else
deviated.

**The gate in §0 is one step short.** `f4c8b7c` added `npm run format:check`
to the gate in AGENTS.md and CI after this plan was drafted, so §0's command
would pass a branch that AGENTS.md would fail. Ran the AGENTS.md gate — §0's
five steps plus `format:check` — on every branch. §0 should be read as
pointing at AGENTS.md rather than as its own copy of the list.

**§2.1.8 understates the shadowing hazard.** It treats shadowing an injected
global as a readability problem. On the framework runtimes it is a hard error:
globals arrive as parameters of the compiled async function, so a top-level
`const toRefs = …` in an item is `SyntaxError: Identifier 'toRefs' has already
been declared` and the whole side fails to run. Caught by the selftest on
`v-destructure.v3`, which declared its own `toRefs`. Renamed it and the write
item's `toRefs` to `refsOf`; per §0 that is a rename, so neither version
bumped. Worth scanning the remaining Vue concepts for `ref`, `computed`,
`watch`, `watchEffect`, `toRefs`, `h`, `mount` as local declarations _before_
flipping a runtime — the list of injected names is `API` in
`src/sandbox/fw/vue.ts`, and it is long.

**`ReactHandle` has no `rerender()`.** Three migrated predicts drove the model
with `r.rerender()`. The real binding's equivalent is `r.update(<X />)` — a
parent-driven re-render of the same instance, so hooks survive it — and the
render counts came out identical. No deviation, just the name to use.

**Phase B's browser spec drives the harness directly (2026-08-07).** §3.6 asks
for a framework-runtimes sibling spec proving a dom run in real browsers, but
no dom content ships with Phase B, so there is no in-app route that reaches
the adapter. `e2e/dom-runtime.spec.ts` therefore navigates the harness page
top-level and posts payloads whose code went through the same guarded
transpile the adapter composes — the deployed pipeline minus the iframe
plumbing, which is covered in vitest with a faked runner and will be exercised
in-app by the first Phase C concept via dom-calibration. Also §3.3's
`DomPayload` gained two message-envelope constants (`DOM_MSG`/`DOM_REPLY`) so
an unrelated postMessage can never be mistaken for a run — an addition, not a
change. A page has no `new URL(..., import.meta.url)` for Vite to rewrite, so
the adapter names the harness through a build-time placeholder the
domHarnessFile plugin resolves; the hashed-name requirement itself is intact.
