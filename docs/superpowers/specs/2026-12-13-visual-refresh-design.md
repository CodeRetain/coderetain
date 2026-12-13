# Visual refresh: neutral light, graphite dark, one typeface

Status: proposed, 2026-12-13. Mockups: the "CodeRetain redesign directions"
design canvas (row A is light mode, row C is dark mode).

## Why

The owner finds the current look hard to defend: blue-gray neutrals with
amber laid on top as a translucent tint, which turns khaki in light mode and
olive-brown in dark; monospace small print on nearly every label; all-caps
eyebrows; and headings in a soft gray that nothing anchors to. The site is
close to launch, and a frontend developer landing on it should see a
credible, current tool at first glance.

They were shown three directions and picked direction A ("Clean slate") for
light mode and direction C ("Night shift") for dark mode, with a single
typeface across both.

## Goals

- Light mode takes direction A's palette: neutral zinc grays, white cards,
  one indigo accent used solid.
- Dark mode takes direction C's palette: graphite surfaces, amber used solid
  (buttons, focus, the run state), never as a tint.
- One typeface, Instrument Sans, for UI and headings in both themes. Code
  stays in the user's chosen code font (JetBrains Mono by default).
- Monospace only for code and for numbers that are read as data (counts,
  expected and received values). Labels, metadata and status lines move to
  the UI font.
- No all-caps labels. No tinted "wash" panels: emphasis comes from a solid
  accent edge, a solid button, or plain surface contrast.
- Headings in full ink with a clear size step; more room between sections.
- The layout moves the mockups show that need no new wording:
  - Home: today's session sits beside the hero instead of below it; the
    five steps become a quiet numbered row; track cards get a progress bar.
  - Track page: the outcomes box and concept cards restyled as in the
    mockup.
  - Challenge: the item bar reads as a breadcrumb; failing tests show
    expected and received side by side in two small boxes.
- Every screen, panel and dialog picks this up, not only the three mocked:
  lesson, topics, skill map drawer, settings, help, privacy, 404.

## Non-goals

- No wording changes. Learner-facing text goes through
  `docs/EDITORIAL-STANDARD.md`, and this is a visual change. Where a mockup
  reworded something ("Streak: 0 days", "Cold attempt"), the shipped text
  stays as it is today. Casing applied by CSS (`text-transform`) is styling
  and may go.
- No behavior changes, no new features, no schema changes.
- The small review fixes queued after this (analytics fetch, walk counter,
  drawer walks, `select` in the keyboard check) are a separate branch.

## Anti-goals

- Any tinted panel that reads muddy against its page, in either theme.
- A theme switch that changes fonts, sizes or layout. Only color may change.
- A practice screen that is slower to scan than today's: the pass count and
  the first failing assertion stay the most prominent things after a run.
- Any contrast regression.

## Constraints

- `src/lib/contrast.test.ts` stays green for both themes and every accent:
  4.5:1 for text, 3:1 for control borders and focus. Its retired-colors list
  gains the colors this change retires.
- The full gate and `CI=1 npm run test:e2e` pass. The e2e specs locate by
  role and text, so restyling should not move them; any that pin a color or
  class get updated with the reason.
- `STYLESEED.md` is the design lock. It is rewritten to record this palette,
  type and shape as the new lock (dated), with the old brand override
  removed.
- One branch, `feat/visual-refresh`, one pull request, before and after
  screenshots of home, a track page and the challenge screen in both themes
  in the PR.

## Approaches considered

1. **Token swap only.** Change the values in `tokens.css` and `theme.css`.
   Fast and low-risk, but keeps the monospace labels, all-caps eyebrows,
   tinted panel structure and old layouts: different, not better presented.
2. **Restyle (chosen).** New tokens, plus a pass through `globals.css`,
   `ui.module.css` and the editor theme in `src/hooks/codemirror.ts` to
   remove the monospace labels, caps and washes, and the layout moves above
   that need no new wording.
3. **Rebuild to the mockups word for word.** Includes the mockups' wording
   changes, each of which needs editorial review. Slower for little visual
   gain.

The owner left the how to Claude; option 2 was chosen as the one that
delivers "better presented" without pulling copy review into a visual change.

## Decisions

**Palette.** Values from the canvas, already checked for AA:

| Role                                        | Light (A)                                  | Dark (C)                                   |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| Page                                        | `#F7F7F8`                                  | `#14171B`                                  |
| Card / header                               | `#FFFFFF`                                  | `#1B1F24`                                  |
| Raised fill (chips, hint rows)              | `#F1F1F3`                                  | `#232830`                                  |
| Ink (headings)                              | `#18181B`                                  | `#EEF0F2`                                  |
| Body text                                   | `#3F3F46`                                  | `#BCC2C9`                                  |
| Muted text                                  | `#5F5F68`                                  | `#8D959E`                                  |
| Hairline                                    | `#E4E4E7`                                  | `#2A3038`                                  |
| Control border                              | `#8E8E96`                                  | `#67717C`                                  |
| Primary button                              | `#4F46E5`, white text                      | `#F5B83D`, `#1A1405` text                  |
| Accent text, links, focus                   | `#4F46E5`                                  | `#F5B83D`                                  |
| Pass                                        | `#15803D`                                  | `#5FD38D`                                  |
| Fail                                        | `#C81E1E`                                  | `#FF7B6E`                                  |
| Editor background                           | `#FFFFFF`                                  | `#111418`                                  |
| Syntax: keyword, function, literal, comment | `#4F46E5`, `#0E7490`, `#15803D`, `#6B6B74` | `#F5B83D`, `#7FC8F8`, `#5FD38D`, `#8A949F` |
| Line gutter                                 | `#71717A`                                  | `#7A848F`                                  |

Track hues keep their meaning (JavaScript yellow, React cyan, Vue green,
TypeScript blue or violet) at the canvas values, as dots and markers, not
fills. The memory-status ramp (fragile, learning, durable) keeps its hues;
its text variants are tuned until the contrast test passes.

**The run band.** Today's dark "chrome" band behind the pass count stays the
one strong surface on the challenge screen. In light mode it becomes a white
band under a hairline with the count in pass or fail color; in dark mode it
is the darkest tier (`#111418`). Its contrast lifts (`--pass-on-chrome`,
`--fail-on-chrome`) are retuned for the new band colors.

**Type.** Instrument Sans for everything that isn't code, both themes.
Headings weight 600 with slight negative tracking. Bricolage Grotesque is
dropped and its import removed. The code-font setting is unchanged.

**Shape.** Cards 12px radius, buttons 8px. Light mode separates surfaces
with hairlines and one very faint shadow on cards; dark mode uses tonal
steps and hairlines, no shadows.

**Accent picker.** The default highlight is now theme-dependent: indigo in
light, amber in dark. Teal, violet and rose stay as options and keep passing
contrast in both themes. The default swatch shows the current theme's
default color, and its accessible name stops claiming "amber".

**Brand marks.** The logo mark and the share image (`npm run
generate:share-image`, which reads `tokens.css`) follow the light palette.

## Left to the builder

- Selector-level changes in the stylesheets, and which component styles
  need touching beyond them.
- How the stored accent value `"amber"` maps to the new theme-dependent
  default, as long as people who never changed the setting land on the
  default and nobody's stored choice is lost.
- Exact text values for the memory-status ramp and the band's pass and fail
  lifts, within the contrast test.
- Whether the four code-font options and editor size controls need any
  visual change at all.

## Calls made while building

A builder check raised these; each was settled by the builder, not the owner.

- The primary button follows a chosen highlight color. The contrast test now resolves teal, violet
  and rose in both themes and holds accent text, the focus ring and button text to AA.
- Three palette values missed AA on the raised fill and were nudged: light control border
  `#86868E`, light pass `#15793A`, dark control border `#6B7580`.
- Small functional tints stay: the faint failing-row tint (under its solid left rail), the
  selected option in a compare item, editor selection and the buggy-line highlight. Panels lose
  their tint and take a 3px accent edge instead.
- Labels change case only. Lowercase strings are capitalised with `::first-letter`; the settings
  headings typed in capitals became sentence case. The default swatch is named "Default".
- The challenge screen keeps its compact sizes and dock height budget; home, track and lesson
  headings get the larger type.
- The challenge breadcrumb is restyled, not reworded: no track name is added.
- The logo mark is a filled square in the primary-action color, so it follows the theme and a
  chosen highlight.
- The track-card bar shows concepts introduced out of total in the track's color. It is
  decorative; the line under it says the same in words.
- StyleSeed: `STYLESEED.md` is rewritten as the new lock. The compiled bundle in `.styleseed/`
  still describes the old one and needs regenerating with `ss-resolve`.
