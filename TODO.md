# todo

- [x] extract the repeated inline-style token blocks into CSS modules — every
      byte-identical repeat now lives in src/styles/ui.module.css (23 classes);
      st() stays for genuine one-offs, near-duplicates deliberately not merged
      to avoid pixel drift
- [x] debounce the run guard properly — replaced the 250ms floor with a trailing
      rerun that coalesces submits while a run is in flight
- [x] mobile layout for the challenge grid — single column under 700px, and
      100dvh so the footer stops hiding under mobile URL bars
- [x] a couple more predict variants per concept — 31 new predicts (v3, plus v4
      on the marquee concepts) across all four tracks, each calibrated by the
      selftest and reviewed for repetition and harness honesty; variants can now
      be any length ≥2 and vNext cycles them without a schema bump
- [x] port selfTest to vitest so content edits are caught in CI
- [x] the skill-map ring animation janks on the first paint occasionally — fixed:
      ring now commits an empty start frame (double rAF) before the transition
      enables, so the fill animates from a painted state on every mount

## before launch

- [x] buy coderetain.dev (coderetain.com is taken) — bought .dev, .tech, and .app
- [x] keyboard-nav + WCAG 2.2 AA pass — audited, fixed, and verified in-browser;
      see docs/A11Y.md for what's covered and what's honestly not
- [ ] screen-reader session with a real JAWS/NVDA/VoiceOver user (the one a11y
      check code can't do)
- [x] fresh-clone check: `npm install && npx vitest run` — 422/422 pass on a
      fresh clone with clean node_modules (same machine, not a second box)
- [ ] ~10 observed usability sessions
- [ ] record the loop GIF: complete a challenge, see it scheduled, then a later
      variant that differs while testing the same concept
- [x] deploy, then verify the CSP the way docs/SANDBOX.md describes — live on
      Cloudflare Pages since July 22 (deployment 06e32c82); the CSP is now
      asserted every run by e2e/sandbox-csp.spec.ts on all three engines
- [x] set VITE_TALLY_FORM_URL once the form exists, VITE_POSTHOG_KEY on deploy
      — both set in the Pages environment, Tally form dW4lzd

## next session (carried from the July 22 review-fixes branch)

Per-session detail lives in docs/REVIEW-FIXES-LOG.md. Consolidated:

- [x] convert the remaining four TS concepts (closures of `t-narrow` pattern) to
      the real `typescript` runtime; add `diagnostic`-expectation content items;
      in-editor diagnostics (dock-only today); hash + immutable-cache ts-worker.js
      — all five TS concepts compile under strict now, two items are graded by a
      diagnostic alone, markers render inline via @codemirror/lint, and the
      worker is `/ts-worker-<hash>.js` with a one-year immutable cache. Markers
      still only refresh on a run; see docs/REVIEW-FIXES-LOG.md session 6
- [x] review-integrity defects, neither previously tracked: a grading run
      could outlive its item and apply to whatever replaced it, and a
      completed item kept its own answer in the draft buffer and handed it
      back when the variant cycled round. Both wrote fabricated
      unassisted-recall records into the append-only log. Runs now carry a
      RunContext and an AbortSignal, terminal completions drop the current
      revision's draft; 17 new store tests, 13 of which fail against the
      previous main. See docs/REVIEW-FIXES-LOG.md session 7
- [x] decide what to do about log records written before the draft fix —
      labelled rather than deleted. Records from a fixed build carry
      `provenance: "verified"`; absence is the signal. state/calibration reads
      only stamped records, display and export read everything, nothing is
      rewritten. Landed with FSRS, session 9
- [x] multi-tab coordination: `appendReview` is a read-modify-write on one
      localStorage key with no `storage` listener and no BroadcastChannel, so
      two open tabs can drop review records — and, found alongside it and
      worse, the snapshot is saved wholesale, so a tab open since before
      another tab's session reverted it on the next keystroke. Records carry
      an id and merge, the log carries an epoch so a reset elsewhere isn't
      undone, and the snapshot merges under rules that only move progress
      forward, reconciled on the storage event and on foreground. 26 new
      tests, 12 of which fail against mutated fixes. See
      docs/REVIEW-FIXES-LOG.md session 8
- [x] two tabs can both grade the same item — `reps` and `vNext` advance once
      per graded review, so the pair is an optimistic-concurrency token
      captured on entry and re-checked at commit; the loser adopts the winning
      state rather than discarding it. Found alongside it: `persist` wrote the
      snapshot wholesale, so this tab's own save could flatten another tab's
      review between storage events. It now merges — drafts excluded, since a
      union can't express a deletion and folding them back resurrects the very
      drafts session 7 drops. See session 10
- [x] per-field stability/difficulty reconciliation needs a schema stamp —
      `updatedAt`, landed with FSRS in session 9. Merges still take a whole
      record, deliberately: under FSRS stability and difficulty are derived
      from each other, so a field-wise merge yields a state neither tab held
- [x] e2e specs for both review-integrity regressions (stale-run navigation,
      completed-draft rotation) and for multi-tab coordination — 5 specs × 3
      engines, 66 → 81 browser tests. Four of the five fail against the code
      that preceded the fixes; the reset/shadow one guards a hazard the fix
      itself introduced and says so in the file. The stale-run spec walks the
      abandoned run into a second challenge, not home: escaping home already
      dropped the result before the fix, so a spec that only escapes home
      passes against the defect
- [x] real `react` and `vue` runtime adapters behind the RuntimeAdapter
      protocol — the published packages (real reconciler, real hooks, real
      `@vue/reactivity` and scheduler, real `@vue/compiler-dom` templates) in a
      disposable framework worker, with JSX transpiled by the compiler chunk
      the typescript runtime already ships. A worker rather than an iframe:
      it keeps terminate-on-render-loop, which an iframe cannot in browsers
      that don't isolate it, at the cost of a DOM — see docs/SANDBOX.md.
      Lesson snippets execute on the concept's runtime now too, so a React
      lesson demonstrates React. `r-stale` and `v-ref` are migrated as the
      pilot; both mini-harnesses stay until the last concept using one moves
- [ ] migrate the remaining React/Vue concepts onto the real runtimes.
      `r-deps` is done; eleven are left, not ten — the original count
      forgot the two checkpoints, which embed the harness like everything
      else: `r-batch`, `r-ref`, `r-cleanup`, `r-memo`, `react-checkpoint`,
      `v-destructure`, `v-computed`, `v-watch`, `v-deep`, `v-flush`,
      `vue-checkpoint`.
      One concept per `content/` branch: drop the embedded mini-harness,
      rewrite components in JSX (React) or `template:`/Composition API (Vue),
      re-calibrate every predict's expected output and every stub/solution
      against real execution, and bump each item's `version` so saved drafts
      stop auto-loading. Retire `mini()` in tracks/react.ts and the
      mini-reactivity blocks in tracks/vue.ts with the last one. Watch for
      the two places the model and the framework genuinely differ: Vue's
      default flush is the microtask, not the write (say `{ flush: 'sync' }`
      or `await nextTick()`), and a real component returns markup, not the
      object the model let tests reach into. What worked on `r-deps`: drive
      the component with props and a `send(patch)` mounter in the do-not-edit
      block rather than rebuilding the model's state setters, and watch for
      lesson code whose identifiers shadow an injected global — a loop
      counter named `render` is legal but no longer reads as one thing
- [ ] `dom` runtime — a harness page with a real DOM, for the vanilla DOM,
      CSS and a11y exercises a worker genuinely cannot host
- [x] item-mix rebalance toward 25% predict / 25% fix / 25% implement /
      15% compare-explain / 10% cumulative; add cumulative mixed-concept
      checkpoints; post-pass "compare with an expert solution" debrief
- [x] recommended daily session (due reviews first, then one new concept) +
      prerequisite-graph "recommended next" (meta.prerequisites now exists,
      no UI surfaces yet)
- [x] e2e coverage for the session card's four states and the map's locked /
      recommended labels; chain the last review straight into the new concept
      instead of routing back through home — the card has five states, not
      four (planSession's five kinds), and all five are covered along with the
      map's recommended block and its locked labels. `continueAfter` now reads
      a `continueTarget()` the button's own label is derived from, so the two
      can't disagree; five existing specs pinned the old ending and were
      rewritten. See docs/REVIEW-FIXES-LOG.md session 11
- [x] FSRS migration on top of the append-only review log; log pruning;
      multi-tab coordination; per-variant difficulty calibration — FSRS-6
      hand-rolled in src/engine/fsrs.ts and fuzzed against ts-fsrs (a
      devDependency that never ships); grades derived from the session in
      engine/grade; schema v3 rescales difficulty to 1–10, reconstructs
      lastReview and adds updatedAt so cross-tab merges know which side is
      newer; pruning caps the log at 20k worst-value-first with a per-concept
      floor; per-variant clean/gave-up rates in state/calibration. 574 tests,
      five mutations verified. See docs/REVIEW-FIXES-LOG.md session 9. Still
      open: the weights are population defaults and nothing fits them yet, and
      nothing surfaces calibration coverage
- [x] code splitting of the 1.23 MB initial chunk — 1,228 kB → 607 kB raw
      (372 → 161 kB gzip). CodeMirror and posthog are their own chunks, the
      editor is warmed from the screens a challenge is one click from, and
      analytics loads on idle behind a capped buffer. The curriculum is ~65%
      of what's left and needs a schema split to move; see docs/decisions.md
- [x] e2e gaps: firefox and webkit projects, predict items, give-up, corrective
      completions, an import/export round trip, and a 320px pass that boots at
      320 instead of resizing into it — 20 tests × 3 engines. e2e/tsconfig now
      runs in the gate; the browser suite itself stays out of CI, reasoning in
      .github/workflows/ci.yml
- [x] two rows still clip instead of wrapping at 320px: the header (~70px,
      taking the help button with it) and the challenge top bar (~12–26px).
      The editor toolbar is fixed. DECIDED: the header's fixed 52px height
      becomes a min-height that only wraps under 360px, so nothing changes on
      desktop or on a normal phone and only the narrowest viewports get a
      two-row header. Done as decided — both bars moved out of `st()` into
      `.crHeader` / `.crChallengeBar` in globals.css, which is where a media
      query can reach them, and the header's actions row had to opt into
      wrapping too or the clip just moved down a line. One new spec × 3
      engines; it fails on all three with the query disabled
- [x] back button from a lesson should return to originating track page;
      per-route meta/OG tags; crash-loop dedupe on client_error — the back
      control is an up-link resolving to the page the lesson was opened from,
      every route carries its own title/description/OG, and repeated crashes
      collapse to 3 sends per fingerprint per minute with the rest preserved
      as a count bucket
- [x] link previews still show the home card for every URL: the meta is applied
      client-side and Slack/Discord/iMessage don't run JS. A build-time
      prerender of the 29 static routes would fix it — done, as a postbuild
      step writing one directory index per route from the same metaFor the
      client uses. index.html's head is now generated between sentinels and
      compared byte for byte by a test, which is what caught the og:/twitter:
      copies sitting two graded items behind the description above them.
      `vite preview` needed a middleware to resolve extensionless paths the
      way both hosts do, or the suite would have passed on a build that still
      unfurled everything as home. See docs/REVIEW-FIXES-LOG.md session 12
- [ ] DOM runtime + CSS/HTML/a11y tracks (post-launch per frozen scope; use a
      standards-tested a11y library + axe, never a homemade accessible-name
      algorithm)
- [ ] kill the dark-theme flash of light. `initAppearance()` runs before
      `createRoot`, which is early enough that no component renders against the
      wrong palette, but not early enough for the browser's first paint: the
      module script that carries it is deferred by spec, so the page paints
      light with no `data-theme` on `<html>` and only then repaints. Only a
      classic, non-deferred, inline `<script>` in the head runs before that
      paint. Affects the people who chose dark, not the light default, so
      weigh it before doing it. Three things make it more than a four-line
      script: `script-src 'self'` blocks inline scripts, so its sha256 has to
      be allowlisted in **both** `vercel.json` and `public/_headers` (only one
      is live at a time, and `vite dev` sends no CSP, so getting it wrong is
      invisible until deploy); the digest covers the exact bytes, so it should
      be computed at build time rather than pasted, or editing the script
      silently breaks the theme; and it has to sit outside the head sentinels
      that `generate:counts` rewrites and `routes.test.ts` compares byte for
      byte, with `scripts/prerender.ts` checked to carry it into all 33 route
      copies.
- [x] housekeeping on the Mac: `npm ci` (sandbox repaired a truncated
      posthog-js), delete .git/stale-locks/ (inert sandbox leftovers),
      `npx playwright install chromium && npm run test:e2e`
