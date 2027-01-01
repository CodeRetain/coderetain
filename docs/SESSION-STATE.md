# Session state

The 30-second index for a session starting work: pointers and status, never
content. A session reads this, then only the files that answer its actual
task — instead of re-deriving the project's state from a 1,300-line log and
two plans. Any PR that changes what is done, in flight, next, or
authoritative updates this file in the same PR, the way generated counts ride
with content changes. `src/session-state.test.ts` holds it to one named
authority and a hard size cap, so it cannot quietly grow into a second plan.

## Authority

- Plan: `docs/audience-expansion-plan.md` — the one AUTHORITATIVE plan.
  Ledgers D1–D17 and E1–E15 bind; closed decisions are implemented, not
  relitigated.
- Writing: `docs/EDITORIAL-STANDARD.md` — mandatory for all learner-facing
  text, with the review rubric. `npm run audit:content` lists candidates.
- Slates: `docs/curriculum-roadmap.md` is the only authority on what
  concepts a track contains.
- Numbers: `docs/counts.generated.md` outranks any hand-written count.
- Workflow: `AGENTS.md` — branching, the gate, e2e discipline.
- Look: `STYLESEED.md` is the visual lock (2026-12-13 refresh: zinc and
  indigo light, graphite and amber dark, one typeface). Colors are tokens;
  `src/lib/contrast.test.ts` holds both themes and every accent to AA.

## Ground truth

Verified against main @ 23091cd (2026-12-13). 4 tracks, 30 concepts,
152 graded items.

Merged — verify, never redo: retired plan Waves 1–4 (#41–#48, #54–#56);
expansion Wave 1 (#63–#68); track test walk (#70); session-state index
(#73); fixes #74–#77, #84, #86; Wave E first drafts (#78–#81) and second
revision (#83, #85); React course plan (#82); React track accuracy pass
(#92, false-for-18.3.1 claims only; its body lists what E16 still owes).

## Now

Lesson visuals: `docs/superpowers/specs/2026-12-31-lesson-visuals-design.md`
has the `scene` block (a picture that opens the lesson, nothing to type), built
for `closures`, `r-batch` and `r-cleanup`, and the older `trace` and `queue`
blocks. Randall's read of those three comes before the other 27.

Content: the reference lessons' second revision is merged (#85); Randall's
approval of them is gate 3, before any bulk rewrite. NEXT: the React course
rebuild (E16, `docs/react-course-plan.md`), starting with the module 1 plan at
`docs/react-course/module-1.md` for Randall's approval before its content.
The JS, Vue and TS rewrites wait for module 1's pilot.

Engineering, alongside: Wave 2 per `docs/entry-modes-and-placement.md` —
entry-mode ask (E2, schema v7) NEXT, then the placement diagnostic. E16's §5
engineering (React in a document, workshop player, lecture, quiz and lab
items) comes before module 1's content.
