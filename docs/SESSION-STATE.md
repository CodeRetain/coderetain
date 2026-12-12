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

## Ground truth

Verified against main @ 41ca574 (2026-12-12). 4 tracks, 30 concepts,
152 graded items.

Merged — verify, never redo: retired plan Waves 1–4 (#41–#48, #54–#56);
expansion Wave 1 (#63–#68); track test walk (#70); session-state index
(#73); fixes #74–#77.

## Now

Content: Wave E, the editorial overhaul (E15, plan §5). Order: standard and
audit, then reference lessons (Randall gate), then React, JS, Vue, TS, then
app copy. No new curriculum until it completes.

Engineering, alongside: Wave 2 per `docs/entry-modes-and-placement.md` —
entry-mode ask (E2, schema v7) NEXT, then the placement diagnostic.
