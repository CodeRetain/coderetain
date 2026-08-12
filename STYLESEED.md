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
- Primary action: #B07D18
- Font: Instrument Sans (UI) · Bricolage Grotesque (display) · JetBrains Mono (code, user-swappable)
- Radius: sharp
- Elevation: light=hairline borders + tonal grouping · dark=tonal ramp + hairline, no floating shadow
- Density: compact
- Motion: Snap restrained
- Imagery/data role: no imagery; the evidence region (test results, expected vs actual) is the only data surface
- Signature move: one inspectable evidence region that ties run status to the specific failing assertion
- Locked: 2026-08-11

## Project overrides

- **Brand override:** the palette recipe's `primary` (#175CD3) and `accent` (#6941C6) are replaced
  by the project's amber brand, `oklch(0.62 0.13 80)` / `#B07D18`, and by the navy ink used for
  primary actions. Cobalt is adopted for its semantic role structure, chrome/surface separation,
  and sparse status color — not for its hue. Contrast is revalidated by `src/lib/contrast.test.ts`.
- **Track hues are functional, not decorative.** `--track-js|react|vue|ts` and the memory-status
  ramp (`--st-fragile|learning|durable`) encode meaning and are exempt from the single-accent
  budget in the same way status colors are.
- **User-selectable accents.** `data-accent="teal|violet|rose"` (absent = amber) must keep every
  semantic pair contrast-valid. Any palette change is applied across all four.
- **Editor surfaces** (CodeMirror gutters, syntax, lint) are themed through CodeMirror's own
  theming API against these tokens. StyleSeed and ui-craft govern the chrome around the editor,
  not the token-level syntax theme.

## ui-craft knobs

- CRAFT_LEVEL 8 — polish pass runs.
- MOTION_INTENSITY 3 — hover and state change only; nothing animates while results are updating.
- VISUAL_DENSITY 7 — compact instrument, not a dashboard wall.
- DESIGN_VARIANCE 4 — the practice screen is a tool used daily; layout risk belongs in marketing,
  not here.
