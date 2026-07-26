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
- [x] fresh-clone check: `npm install && npx vitest run` — 188/188 pass on a
      fresh clone with clean node_modules (same machine, not a second box)
- [ ] ~10 observed usability sessions
- [ ] record the loop GIF: complete a challenge, see it scheduled, then a later
      variant that differs while testing the same concept
- [ ] deploy, then verify the CSP the way docs/SANDBOX.md describes
- [ ] set VITE_TALLY_FORM_URL once the form exists, VITE_POSTHOG_KEY on deploy

## next session (carried from the July 22 review-fixes branch)

Per-session detail lives in docs/REVIEW-FIXES-LOG.md. Consolidated:

- [x] convert the remaining four TS concepts (closures of `t-narrow` pattern) to
      the real `typescript` runtime; add `diagnostic`-expectation content items;
      in-editor diagnostics (dock-only today); hash + immutable-cache ts-worker.js
      — all five TS concepts compile under strict now, two items are graded by a
      diagnostic alone, markers render inline via @codemirror/lint, and the
      worker is `/ts-worker-<hash>.js` with a one-year immutable cache. Markers
      still only refresh on a run; see docs/REVIEW-FIXES-LOG.md session 6
- [ ] real React/Vue runtime adapters (`dom`, `react`, `vue`) behind the
      RuntimeAdapter protocol — iframe/real-package grading for production-facing
      exercises; keep plain-JS models for demonstrations only
- [ ] item-mix rebalance toward 25% predict / 25% fix / 25% implement /
      15% compare-explain / 10% cumulative; add cumulative mixed-concept
      checkpoints; post-pass "compare with an expert solution" debrief
- [x] recommended daily session (due reviews first, then one new concept) +
      prerequisite-graph "recommended next" (meta.prerequisites now exists,
      no UI surfaces yet)
- [ ] e2e coverage for the session card's four states and the map's locked /
      recommended labels; chain the last review straight into the new concept
      instead of routing back through home
- [ ] FSRS migration on top of the append-only review log; log pruning;
      multi-tab coordination; per-variant difficulty calibration
- [ ] code splitting of the 1.23 MB initial chunk
- [x] e2e gaps: firefox and webkit projects, predict items, give-up, corrective
      completions, an import/export round trip, and a 320px pass that boots at
      320 instead of resizing into it — 20 tests × 3 engines. e2e/tsconfig now
      runs in the gate; the browser suite itself stays out of CI, reasoning in
      .github/workflows/ci.yml
- [ ] three rows clip instead of wrapping at 320px, found by the e2e pass: the
      editor toolbar (Run's right edge lands ~43px past the viewport, the
      pane's overflow:hidden eats the tail), the header (~70px, taking the
      help button with it), and the challenge top bar (~12–26px). ui.reviewBar
      already solves exactly this with flex-wrap
- [ ] back button from a lesson should return to originating track page;
      per-route meta/OG tags; crash-loop dedupe on client_error
- [ ] DOM runtime + CSS/HTML/a11y tracks (post-launch per frozen scope; use a
      standards-tested a11y library + axe, never a homemade accessible-name
      algorithm)
- [ ] housekeeping on the Mac: `npm ci` (sandbox repaired a truncated
      posthog-js), delete .git/stale-locks/ (inert sandbox leftovers),
      `npx playwright install chromium && npm run test:e2e`
