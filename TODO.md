# todo

- [ ] extract the repeated inline-style token blocks into CSS modules — the st()
      helper was meant to be temporary
- [ ] debounce the run guard properly (the 250ms floor in the store is crude and
      swallows a fast second run)
- [x] mobile layout for the challenge grid — single column under 700px, and
      100dvh so the footer stops hiding under mobile URL bars
- [ ] a couple more predict variants per concept; two feels thin once you've
      seen both
- [x] port selfTest to vitest so content edits are caught in CI
- [ ] the skill-map ring animation janks on the first paint occasionally, look
      into it

## before launch

- [ ] buy coderetain.dev (coderetain.com is taken; .app/.io as alternates)
- [x] keyboard-nav + WCAG 2.2 AA pass — audited, fixed, and verified in-browser;
      see docs/A11Y.md for what's covered and what's honestly not
- [ ] screen-reader session with a real JAWS/NVDA/VoiceOver user (the one a11y
      check code can't do)
- [ ] fresh-clone check: `npm install && npx vitest run` on a clean machine
- [ ] ~10 observed usability sessions
- [ ] record the loop GIF: complete a challenge, see it scheduled, then a later
      variant that differs while testing the same concept
- [ ] deploy, then verify the CSP the way docs/SANDBOX.md describes
- [ ] set VITE_TALLY_FORM_URL once the form exists, VITE_POSTHOG_KEY on deploy
