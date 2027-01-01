# StyleSeed — Design Lock

<!-- Selections persist here. This file cannot waive StyleSeed core invariants. -->

- App domain: education
- Surface: web-app
- Surface adapter: product-ui
- Page type: detail
- Output grammar: technical-instrument
- Grammar path: built-in:engine/RULESETS.md
- Grammar fallback: technical-instrument
- Reference confidence: n/a
- Brand recipe: developer-platform
- Palette recipe: cobalt-instrument
- Aesthetic profile: none
- Skin: custom
- Primary action: #4F46E5 (light) · #F5B83D (dark)
- Font: Instrument Sans (UI and headings, both themes) · JetBrains Mono (code, user-swappable)
- Radius: 12px cards · 8px controls · full-round chips
- Elevation: light=hairline borders + a faint card shadow · dark=tonal ramp + hairline, no shadow
- Density: compact on the practice screen; roomier type on home and track pages
- Motion: Snap restrained
- Imagery/data role: no imagery beyond lesson pictures; the evidence region (test results, expected vs actual) is the only data surface
- Signature move: one inspectable evidence region that ties run status to the specific failing assertion
- Locked: 2026-12-13 (replaces the 2026-08-11 lock)

## Project overrides

These record decisions the owner made on 2026-12-13, choosing between three mockup directions.
The spec is `docs/superpowers/specs/2026-12-13-visual-refresh-design.md`. Where the compiled
bundle in `.styleseed/effective-rules.md` disagrees with this section, this section is the
owner's decision and the bundle is out of date: it still describes the 2026-08-11 lock and needs
regenerating with `ss-resolve`, which was not installed when this lock was written.

- **Two themes, two accents.** Light is zinc neutrals with indigo `#4F46E5` as the accent and the
  primary action. Dark is graphite with amber `#F5B83D`. The accent is used solid (buttons, focus,
  a 3px edge on the card that matters, links), never as a tinted panel, so neither theme can turn
  muddy the way the old amber washes did. The indigo is the owner's explicit choice; the core
  method's note against "generic indigo" is about decoration by default, and here the hue earns its
  place as the one accent on an otherwise neutral ramp.
- **One typeface.** Instrument Sans sets everything that isn't code, headings included, in both
  themes. A theme switch changes color and nothing else. Monospace is for code and for numbers that
  must line up (run counts, step numbers, evidence values). Labels are sentence case; strings
  authored lowercase are capitalised by CSS so no learner-facing copy changes.
- **Radius beyond the grammar's 4–8px range.** Cards are 12px. The practice screen keeps its
  compact rhythm; the extra radius is on cards, not on rows or controls.
- **Run band.** Light mode draws it as a white band under a hairline and lets the count's own
  color (`--pass-on-chrome` / `--fail-on-chrome`) carry the state. Dark mode keeps it the darkest
  tier. It remains the screen's one status surface.
- **Track hues are functional, not decorative.** `--track-js|react|vue|ts` and the memory-status
  ramp (`--st-fragile|learning|durable`) encode meaning and are exempt from the single-accent
  budget the same way status colors are. They appear as dots, rules and progress fills.
- **User-selectable accents.** `data-accent="teal|violet|rose"` re-points the accent and the
  primary action; absent means the theme's own accent. `src/lib/contrast.test.ts` checks every
  accent in both themes, not only the defaults.
- **Editor surfaces** (CodeMirror gutters, syntax, lint) are themed through CodeMirror's own
  theming API against these tokens. StyleSeed and ui-craft govern the chrome around the editor,
  not the token-level syntax theme.

## ui-craft knobs

- CRAFT_LEVEL 8 — polish pass runs.
- MOTION_INTENSITY 3 — hover and state change only; nothing animates while results are updating.
  The exception is a lesson's picture (the `scene` block), which the owner asked for on
  2027-01-01: its parts move between steps, only after the reader presses a button, and not at
  all under reduced motion.
- VISUAL_DENSITY 7 — compact instrument on the practice screen, not a dashboard wall.
- DESIGN_VARIANCE 4 — the practice screen is a tool used daily; layout risk belongs in marketing,
  not here.
