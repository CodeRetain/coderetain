# Review-fixes session notes

Working notes from the `review-fixes` branch (2026-07-22), responding to the
external review finding that the scheduler measured eventual success rather
than recall. Session notes, not reference docs — `docs/decisions.md` and the
code stay the source of truth.

## What changed

**Assistance-aware scheduling** (`src/engine/scheduler.ts`, `src/state/store.ts`)
The store measures each item session: first graded attempt (pass/fail),
attempt count, hint tier at the passing run (`none | conceptual_hint |
code_hint | solution_revealed`, derived from the existing 3-tier ladder —
last tier is always the solution), and elapsed time. `resolveReview` replaces
the bare easy/hard rating as the scheduling input:

- unassisted first-attempt pass — full growth, easy ×1.3 (unchanged model)
- conceptual hint, first-attempt pass — flat ×1.3 growth, rating capped
- hint code seen, or failed attempts first — stability holds, due tomorrow
- solution revealed — scheduled as a lapse (stability ×0.4, lapses+1, due
  tomorrow), *whatever the rating says*
- hints revealed after the passing run (curiosity) don't count against you

"Mark lapsed" now sets a `relearn` flag on the memory record. A relearn
concept returns to the normal schedule only through a corrective completion
(a pass without revealing the solution); revealing the solution keeps it in
relearn, due tomorrow again. Corrective completions commit at pass time with
no felt-rating step.

**Append-only review log** (`src/state/persistence.ts`, `coderetain-log-v1`)
One immutable record per finished review: ts, conceptId, variantId (item
key), firstAttemptResult, attempts, assistanceLevel, rating (null when none
was collected), elapsedMs, scheduledIntervalDays (the interval this review
scheduled), actualDelayDays (now − previous dueAt; chained with the previous
record's scheduled interval this reconstructs every real gap). Lives under
its own key so the wholesale snapshot writes never touch it; rides along in
export envelopes and is restored on import. This is the calibration corpus
for the future FSRS migration.

**Snapshot schema v2** — memory records may carry `relearn`; streak days are
local. v1 localStorage and v1 backup files migrate on load/import; unknown
versions are still rejected.

**Analytics** (`src/lib/analytics.ts`) — new events, enum/bucket props only,
never code/answers/hint text: `first_attempt_success`, `attempt_count`
(1/2/3/4+), `assistance_level`, `review_rating`, `lapse_corrective_completion`,
`overdue_delay` (bucketed), `review_session_completed` (fine-grained outcome
enum from `classifyReview`). Privacy page updated to match.

**Draft saving** — `setDraft` debounces a persist ~1s after the last
keystroke; `pagehide`/`visibilitychange` flush anything pending.

**Storage failure** — a save that fails after the boot probe raises
`storageError`; the footer shows a dismissible warning that re-arms only
after a successful write.

**Local-time streak** (`localDayNumber`) — day identity uses the timezone
offset at each instant, so midnight and both DST transitions behave; v1 UTC
day indexes are re-anchored via that day's UTC noon (no streak loss).

Tests: 246 passing (208 existing kept green, 38 added), including forced-TZ
DST cases (`src/engine/streak-tz.test.ts`) and store-level sessions driven
through a faked sandbox (`src/state/store-review.test.ts`).

## Deliberately deferred

- **FSRS itself** — unchanged plan (see `docs/decisions.md`); this branch
  builds the honest inputs, not the new model.
- **Intro/practice logging** — the log records reviews (incl. corrective)
  only. If FSRS calibration wants first-learn events, add them then.
- **Log growth** — unbounded append (~300 bytes/record; years of daily use
  fit comfortably in localStorage). No pruning/compaction yet.
- **Multi-tab** — log append is read-modify-write, last-writer-wins, same
  posture as the snapshot. No cross-tab coordination.
- **Relearn ratings** — corrective completions ask no felt rating (it could
  not affect the schedule); their log records carry `rating: null`.
- **`attempt_count` "0" bucket** — marking lapsed without a graded run emits
  bucket "0" alongside the specified 1/2/3/4+.
- **elapsedMs is wall clock** — item entry to terminal event, idle included;
  no pause detection.
- **Extreme zones** — the v1 streak migration's UTC-noon anchor can shift the
  recorded day by one in UTC+13/+14; the count itself is always preserved.
- **Workspace artifact** — the sandboxed mount used for this session couldn't
  unlink files, so stale git lock files and `tmp_obj_*` leftovers were moved
  to `.git/stale-locks/` (plus a few unremovable `tmp_obj_*` under
  `.git/objects/*/`). All are inert; delete them normally from macOS if they
  bother you. `git fsck` is clean.
