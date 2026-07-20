# Privacy

The same text the app shows under footer → privacy, kept here so
it's reviewable in the repo and in diffs. If the two drift, the app is wrong —
`src/components/PrivacyView.tsx` is the copy that ships.

## What stays on your machine

Everything you write. Challenge code runs in a Web Worker in your own browser
and is graded there. Drafts, review schedule, streak, and ratings live in
localStorage under `coderetain-v1` and are never uploaded.

## What gets sent

A fixed allowlist, defined in `src/lib/analytics.ts`:

`visit`, `lesson_open`, `challenge_start`, `challenge_pass`, `challenge_fail`,
`review_return`, `email_submit`

Each may carry the concept id, the track, the mode (intro / practice / review),
and the challenge kind. `track()` filters to exactly those four keys, so adding
a caller can't widen the payload by accident.

Never sent: editor contents, submitted code, predict answers, hint usage, or any
identifier tied to a person. Autocapture and session replay are disabled in
code, and `identify()` is never called.

## Third parties

- **PostHog** — the events above. Free tier.
- **Tally** — your email and roadmap answer, only if you fill in that form.

Fonts are bundled, so a normal visit contacts nothing but the origin serving the
app. The CSP in `vercel.json` enforces this: `connect-src` is limited to self
plus PostHog, `font-src` to self.

## Retention

Usage events: 12 months. Email addresses: until unsubscribe, with an
unsubscribe link in every send.

## Opting out

A toggle in the app, stored locally. Do Not Track is honoured before the toggle
is even consulted — with DNT on, `init()` returns early and PostHog never loads.
