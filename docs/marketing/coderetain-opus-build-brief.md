# CodeRetain — Build Brief (handoff for a fresh session)

_Historical document — this build shipped. Item counts, test totals, and copy
directives below are frozen at the time of writing; current counts are
generated into `docs/counts.generated.md`, and the current positioning
(retention practice for frontend developers who have learned the concepts
before) lives in `coderetain-launch-assets.md`._

You are picking up a project mid-flight. Read this whole brief before touching anything. Your job is the **pre-launch hardening build**: data safety, sandbox honesty, analytics, email flow, and copy corrections. The content and tracks are DONE — do not author new curriculum.

## 1. Context you don't have

**Product:** CodeRetain (name is FINAL — no rename) — a local-first spaced-repetition trainer for developers. Loop: 2-minute lesson → real code challenge graded by tests in a Web Worker → review _variants_ scheduled by an SM-2-style engine. No accounts, no backend; state lives in localStorage under `coderetain-v1`. Free.

**Repo:** `~/Downloads/coderetain` on Randall's Mac. Vite + React 18 + TypeScript.

- `src/content/tracks/{js,react,vue,ts}.ts` — 23 concepts (JS 6, React 6, Vue 6, TS 5), 69 graded items. Aggregated in `src/content/concepts.ts` (also exports `TRACKS` metadata).
- `src/sandbox/` — `worker-src.ts` (worker source string: asserts, console capture, exec/tests modes), `runner.ts` (host side: **fresh Worker per run, terminated at 2s timeout** — this already exists), `selftest.test.ts` (runs EVERY item: stub must fail, solution must pass, predict output must match real execution).
- `src/engine/` — SM-2 scheduler + tests. `src/state/store.ts` — store via useSyncExternalStore; persistence to localStorage. `src/components/home/HomeView.tsx` — track-grouped home.
- Framework challenges grade against small in-worker harnesses that mirror React/Vue observable semantics (no DOM, no framework bundles). TS challenges grade the runtime half of type concepts.

**Validation contract (non-negotiable):** after ANY change: `npm install` once, then `npx vitest run` → expect **78 passed** (9 scheduler + 69 selftest), `npx tsc --noEmit` → clean, `npm run build` → succeeds. Content files use template literals — challenge code avoids backticks (string concat only), no TS syntax inside stub/solution/example/predict code.

**Marketing docs (also in scope):** `coderetain-free-growth-plan.md` and `coderetain-launch-assets.md` — the launch plan and human-voice channel copy. They currently contain claims your build must make true or must soften (below).

**Out of scope — do not do:** CSS/HTML/accessibility tracks (they exist only as course outlines; grading them needs a DOM/iframe harness — a different engine, deferred). New concepts in existing tracks. Part B backend (accounts/sync/Stripe/Neon). Renaming anything — the name is settled: CodeRetain.

## 2. Build tasks, in order

### Task 1 — Progress export / import / reset (data safety)

localStorage-only progress is a durability liability and the copy advertises it heavily.

- **Export:** button (home footer or a small settings affordance matching the existing style system — see `src/lib/style.ts` `st()` helper and MONO token) that downloads the full `coderetain-v1` state as JSON: `{ schemaVersion, exportedAt, state }`.
- **Import:** file picker → parse → validate shape (schemaVersion match; `mem` records have stability/difficulty/dueAt/reps/lapses/vNext) → explicit confirm ("replaces current progress") → write → re-render.
- **Reset progress:** two-step confirmation. No accidental one-click wipe.
- **Indicator:** small "progress saved locally · [date]" line + one-sentence warning that clearing browser data clears progress, with the export link right there.
- Accept: export→wipe→import round-trips to identical state; suite stays green.

### Task 2 — Sandbox verification + honest claims

Already true (verify, don't rebuild): fresh Worker per submission; 2s terminate; timeout surfaced in UI ("terminated at 2s").

- **Add CSP at the deploy layer** (config file for the chosen static host — Vercel `vercel.json` headers / Netlify `_headers` / CF Pages `_headers`): `default-src 'self'`, `worker-src` as the build requires (likely `blob:` + self), `connect-src` restricted to self + the analytics origin from Task 3 only. Goal: `fetch` from challenge code fails in production.
- **Verify and write down** (docs/SANDBOX.md, ~15 lines): loops killed at 2s ✓, worker recreated per run ✓, network blocked by CSP ✓ (test with a challenge that calls fetch), console output truncated so huge logs can't freeze the UI (add a cap in `worker-src.ts` mkConsole if absent — careful: `selftest` runs the worker source in node; keep it environment-agnostic).
- **Shadow worker globals** as defense-in-depth alongside CSP: at the top of the worker source, set `self.fetch`, `self.XMLHttpRequest`, `self.WebSocket`, `self.importScripts`, and `self.indexedDB` to undefined before user code runs (keep `selftest` node-compatible — guard with typeof).
- **Wording change everywhere** (app + both marketing docs): "sandboxed Web Worker" → **"isolated Web Worker with a test harness and a 2-second execution timeout."** "Sandboxed" returns only after SANDBOX.md exists and its claims are tested.

### Task 3 — Analytics, Option A (honest telemetry)

Decision already made: keep analytics, fix the language.

- PostHog free tier: **no session replay, no autocapture**. Explicit event allowlist only: `visit`, `lesson_open`, `challenge_start`, `challenge_pass`, `challenge_fail`, `review_return`, `email_submit`. Never capture editor contents, submitted code, predict answers, or hint usage text.
- Visible opt-out toggle (persist the choice locally); respect DNT.
- **Self-host the font:** `index.html` currently loads JetBrains Mono from fonts.googleapis.com — a third-party request on every visit. Bundle it locally (e.g. @fontsource/jetbrains-mono) and delete the Google Fonts links, so the third-party list is PostHog + email vendor only.
- One-screen privacy page: what's collected, why, retention, third parties (PostHog + the email form vendor), opt-out.
- **Copy replacement everywhere** (app hero, README, both marketing docs): delete "nothing phones home", "no server", "runs 100% in your browser" as absolutes. Replacement: **"No account. Your code and progress stay in your browser. Limited anonymous usage stats help improve the lessons — opt out anytime."**

### Task 4 — Email capture after first value

- Trigger: after the user **completes their first challenge** (not on page load). Small dismissible inline prompt, not a modal.
- Offer: "Get new lessons + early access to sync and review reminders." (Reminders/sync are Part B — phrase as early access, don't promise dates.)
- After submit, one roadmap question: "What next — deeper TypeScript, Node, testing, or more JS/React/Vue?"
- Vendor: Tally embed or Buttondown form, free tier. Nothing gated behind it.

### Task 5 — Copy corrections in the two marketing docs

- **Forgetting claim:** replace every "right before you'd forget" with "scheduled with spaced repetition — shaky concepts come back sooner, solid ones later." (The precise-timing claim returns when retention data supports it.)
- **Terminology, one hierarchy everywhere:** platform CodeRetain → 4 _tracks_ → 23 _concepts_ → each concept = lesson + intro _challenge_ + 2 _review variants_ (69 graded items). Landing page states per-track counts plainly (prevents looking bigger than it is).
- **One question per channel:** Show HN asks ONLY the variant-quality question ("do review variants test the concept without letting you reuse the old answer?"). The roadmap poll lives in-app (Task 4). Reddit keeps "what do you keep re-learning?". PH asks for first-session reports.
- **HN repost note:** replace "one re-submit weeks later is fine" with: little traction → one later re-submit acceptable; meaningful traction → wait for a substantial product development.
- **r/Anki post:** drop "Longtime lurker" unless literally true; "people who actually understand SRS" → "people who have used or studied spaced-repetition scheduling deeply."
- **PH launch checklist to add:** maker profile complete, draft scheduled days early, gallery checked on mobile, first comment ready, links tested, a friend on bug-watch, no vote solicitation.
- **Demo GIF spec:** complete a challenge → see it scheduled → show a later review _variant_ that differs while testing the same concept. The GIF shows the loop, not the editor.
- **Landing page additions:** a 5-step "How it works" (learn → write code → test feedback → rate → variant returns) and an honesty note: "Early experiment; scheduler is SM-2-inspired and will evolve with real learning data."
- **Never claim** CSS/HTML/accessibility tracks anywhere — they don't exist yet.

### Task 6 — Prototype UI cleanup (app)

- The footer currently shows a **demo clock** (time-travel) and a **"wipe demo data"** button (`src/components/Footer.tsx`, clock state in store) — prototype tooling, not launch UI. Gate both behind a `?demo=1` query flag; ship a normal footer (privacy link, version, GitHub link if public).
- Mobile: `App.tsx` uses `height:100vh` → change to `100dvh`; the two-column challenge grid is desktop-only (per TODO.md) — make it single-column under ~700px.
- Scheduler naming: the engine self-describes as a "simplified SM-2-ish model" — all public copy says **"SM-2-inspired"**, never bare "SM-2" (marketing docs already updated; check app copy).
- **Licensing:** the repo is MIT and contains the proprietary curriculum in `src/content/tracks/`. Before the repo goes public, either move content to a private package or add explicit mixed licensing (code MIT, content all-rights-reserved) in LICENSE + README. Do not publish as-is.

### Task 7 — Part B triggers, staged (plan doc edit)

Replace the single trigger with per-feature gates: accounts/sync when users ask to continue across devices; email reminders when users complete sessions but miss review dates; deeper coursework when free modules get completed + requests come in; server-executed exercises only when something can't run in-browser; payments only with a defined package + willing buyers. Example composite gate: 50 users reviewing across 3 separate weeks, 20 sync/backup requests, 10 founding-plan yeses.

## 3. Pre-launch gate (ordered, from the plan doc — keep in sync)

1. Domain purchase (name settled: CodeRetain; coderetain.com is TAKEN — buy **coderetain.dev**, with .app/.io as alternates, ~$10-15/yr) → 2. Task 3 shipped → 3. Task 5 claims fixed → 4. Task 2 verified + SANBOX.md → 5. Task 1 shipped → 6. terminology pass → 6b. a11y self-audit of the app's own UI (keyboard nav end-to-end, visible focus, accessible names on all controls — HN will check) + fresh-clone `npm install && vitest` check → 7. ~10 observed usability sessions → 8. loop GIF recorded → 9. Task 4 live → 10. deploy → Show HN first, learn from it, then one community per day (r/SideProject, r/reactjs, r/vuejs, r/typescript; Showoff Saturday for r/javascript + r/webdev; Product Hunt week 2).

## 4. Definition of done

All seven tasks merged; `npx vitest run` 78 green, `tsc --noEmit` clean, `npm run build` passes; deployed preview has working CSP (fetch-from-challenge blocked) and makes **zero** Google Fonts requests; export/import round-trip verified; privacy page live; demo tooling invisible without `?demo=1`; licensing resolved before any public repo; both marketing docs contain zero absolute privacy claims, zero "sandboxed" without the timeout phrasing, zero bare "SM-2", zero "right before you forget", and zero mentions of tracks that don't exist.

**Time budget honesty:** this build plus launch prep is realistically **20–35 hours**, not a weekend. Each community launch is ~30 min of posting and 2–4 hours of comment presence; HN alone is a half-day.
