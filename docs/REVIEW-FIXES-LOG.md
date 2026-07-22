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

## Session 2 (same branch): routing, crash screen, phone-width review bars

**URL routing + deep links** (`src/router/routes.ts`, `src/state/store.ts`)
History-API routing with no router dependency: a pure route table
(parse / format / title, fully unit-testable) plus a thin store integration
in the same external-store style as everything else. Canonical paths: `/`
home, `/privacy`, `/:track` (javascript / react / vue / typescript — slugs
from the track labels; the short ids `js`/`ts` are accepted as aliases and
rewritten in place), `/:track/:conceptId` for lessons. Concept slugs ARE the
content ids: already stable kebab-case, unique, and the same key persistence
and analytics use, so a link and a memory record can only break together.
Refresh restores the view the URL names; back/forward replay through one
popstate handler; internal nav is pushState only (real anchors via a small
NavLink where links are new, so cmd-click still opens tabs); unknown paths
render a 404 view with a home link; document.title follows the route;
`?demo=1` rides along on every transition. Review flow stays OUT of the URL
deliberately: a review challenge lives at `/` (its entry point) and a browse
challenge at its concept's URL, so a mid-item refresh lands on the entry
point with the due queue intact. New track pages are linked from the home
section headings. SPA fallback for Cloudflare Pages in `public/_redirects`
(`/* /index.html 200`; static files win before redirects are consulted) and
a matching `rewrites` entry in vercel.json, which claims to be kept in sync.

**Error boundary** (`src/components/ErrorBoundary.tsx`, `src/main.tsx`)
Top-level class boundary that depends on nothing that can crash with the app
(no store import — persistence helpers and static markup only). Three escape
hatches ordered by destructiveness: Reload; Download my data (an importable
export envelope when the snapshot still parses, the raw localStorage strings
when it doesn't — corrupt data is exactly when a rescue copy matters most);
Reset saved data behind the same two-click arm/confirm pattern settings
uses, never silent. The catch emits `client_error` — the bare event name is
the whole payload, no message and no stack, because stacks can quote user
code. The privacy page lists the new event automatically and gained a
sentence saying exactly that.

**Phone-width review bars** (`src/styles/ui.module.css`, `RateBar`,
`OutcomeBar`, `DueBanner`, `ChallengeView`)
The rate and outcome bars were single-row flex with no wrap and clipped at
narrow widths. A shared `ui.reviewBar` (layout only; colors stay with each
component) wraps at 320px+: the long mono explainer gets `flex:1 1 220px` so
it fills leftover row space or drops to its own row, and the continue button
right-aligns via `margin-left:auto`, which keeps working after a wrap where
a `flex:1` spacer doesn't. The relearn/lapsed variants ride the same class.
DueBanner wraps the same way; the challenge top-bar title now ellipsizes
instead of forcing overflow.

Tests: 271 passing (246 kept green, 25 added) — route parsing/matching and
slug shape/uniqueness/round-trip over the whole content registry, plus
store-level routing: applyPath as the refresh/popstate path, transient
challenge state cleared on route arrival, and a stubbed-window init checking
alias canonicalisation, one pushState per nav, and popstate replay.

## Deferred (session 2)

- **Back buttons are blunt** — the lesson's "← concepts" and challenge Esc
  go home, not to the track page you may have come from; no scroll position
  restoration. The browser's own back button does the right thing.
- **Challenge state is un-addressable by design** — no `/review` URL; a
  mid-item refresh returns to the entry point. Drafts survive (persistence),
  the item session (attempts, hint tier, elapsed) intentionally doesn't.
- **Client-side 404s answer HTTP 200** — inherent to the `/* /index.html
  200` fallback; fixing it needs an edge function, not worth it yet.
- **Per-route meta** — titles only; no per-route description/OG tags.
- **Raw rescue dump isn't importable** — when the snapshot no longer parses,
  the crash screen downloads the raw localStorage strings; Import backup
  (rightly) rejects that shape. It's a rescue copy for hand repair.
- **`client_error` has no crash-loop dedupe** — one event per boundary
  catch; a reload loop emits one per attempt.
- **320px verified by arithmetic + build, not on a device** — the widest
  row (two rate buttons ≈ 267px) fits 320 − 2×16 padding = 288px.
- **Workspace artifacts again** — the mount still forbids unlinking, so
  `vite build` can't empty `dist/`; stale `dist` trees were moved to
  `.git/stale-locks/` like the earlier leftovers. node_modules was installed
  from inside the sandbox; an interrupted first attempt truncated
  `posthog-js` (missing `dist/module.d.ts`) and was repaired by overlaying
  the published tarball — a fresh `npm ci` on a normal machine is cleaner.
