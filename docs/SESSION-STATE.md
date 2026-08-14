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
  Ledgers D1–D17 (carried from the retired plan) and E1–E14 bind; closed
  decisions are implemented, not relitigated.
- Slates: `docs/curriculum-roadmap.md` is the only authority on what
  concepts a track contains.
- Numbers: `docs/counts.generated.md` outranks any hand-written count.
- Workflow: `AGENTS.md` — branching, the gate, e2e discipline.
- History, when needed: `docs/REVIEW-FIXES-LOG.md` (session notes),
  `docs/decisions.md`.

## Ground truth

Verified against main @ 7e40539 (2026-08-13). 4 tracks, 30 concepts,
152 graded items.

Merged — verify, never redo: retired plan Waves 1–4 (#41–#48, #54–#56);
release hygiene from the 2026-08-11 external review (#61, log session 13);
expansion plan Wave 1 complete — adoption (#63), marketing count drift
(#64), topic canonicalization (#65), E6 compare reveal-on-fail (#66),
lapse difficulty leak (#67), E14 positioning (#68).

## Now

Expansion plan Wave 2 — entry modes and placement. Design doc:
`docs/entry-modes-and-placement.md`. Build order is serialized there:

1. Track test walk — **DONE (#70)**
2. Entry-mode ask on the track page (E2, schema v7) — **NEXT**
3. Placement diagnostic, routing with no memory writes (E3/E4, schema v8)
   — after 2

Then Waves 3–7 per the plan §5. Randall-only gates: plan §6.
