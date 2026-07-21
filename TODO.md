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
