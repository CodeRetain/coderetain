# CodeRetain — Free Advertising & Credits Plan

_Goal: maximum initial adoption at $0 spend → email list + traction signals + stacked free credits that fund the Part B backend (Neon / Vercel-Fly / Stripe / Resend / Sentry)._

**Repositioning ahead, publish-gated (E14, `docs/audience-expansion-plan.md`
§1):** the product is broadening from "refresher for developers who already
know this" to programmers learning a new language or framework too. The
go-forward message:

> **Learn it. Practice it. Keep it.**
> Guided frontend courses for programmers — plus adaptive review that keeps
> the knowledge available when you need it.

Alternate framing: "Frontend knowledge that sticks. New to React, Vue,
TypeScript, or modern JavaScript? Learn through executable practice. Already
experienced? Test out and review only what you're forgetting."

That message describes guided foundations that don't exist yet — they're the
pilot, Waves 3–4 of `docs/audience-expansion-plan.md` §5, gated on a Randall
verdict at §6. Everything in this plan — the launch-week posts, the weekly
article cadence, the templates in `coderetain-launch-assets.md` — stays on
today's true claim, retention practice plus the Test path, until that
verdict lands. Don't fold "learn it" or "guided courses" language into any
post before then.

---

## Blockers before launch prep

**1. Name — SETTLED: CodeRetain.** Zero public collisions, clean SEO and socials. Only remaining action: buy the domain — coderetain.com is already taken (registered June 2026), but **coderetain.dev** is available (.app and .io as alternates; npm package name and GitHub org also unclaimed as of today). ~$10-15/yr, the plan's one unavoidable spend. All assets are already written as CodeRetain.

**2. Open-source or closed — SETTLED: open-core, mixed licence in one repo.** The app code is MIT; the curriculum under `src/content/` is all rights reserved, source-visible so the app builds and the grading can be audited. `LICENSE` states the split and `src/content/LICENSE` spells out the reservation. That keeps the free channels open (GitHub stars/trending, awesome-list PRs, HN goodwill, Accelerator eligibility, OSS tiers at Sentry) without handing away the thing that took the longest to write. Splitting content into a private package stays available later if reuse becomes a real problem; it isn't one yet.

---

## Phase 0 — Make it advertisable (Week 1, ~3 hrs)

The app is local-only with no public URL. Nothing can be promoted until this exists. (Content is ready: 30 concepts / 152 graded items across 4 tracks — six JS mechanics in depth plus React/Vue/TS starters — all machine-validated by the self-test suite; `docs/counts.generated.md` is generated from the registry and is the number to copy from.)

- [ ] Create GitHub account + push the repo (history is clean and each commit builds; check `LICENSE` reads right on the GitHub landing page before making it public)
- [ ] Deploy Part A to a free static host — it has no backend, so hosting is $0: Vercel Hobby, Cloudflare Pages, or Netlify. Free subdomain (coderetain.vercel.app) is acceptable for HN/PH; a custom domain (~$10/yr) is the only unavoidable spend if you want one
- [ ] Add email capture — Tally form (free) or Buttondown free tier, wired to `VITE_TALLY_FORM_URL`. It fires **after the user completes their first challenge**, never on page load, as a small dismissible inline prompt rather than a modal. Offer: "Get new lessons + early access to sync and review reminders." Sync and reminders are Part B, so phrase them as early access and don't promise dates. After submit, one roadmap question: **"What next — deeper TypeScript, Node, testing, or more JS/React/Vue?"** Nothing in the app is gated behind any of this. **It's still the critical asset**: Part A has no accounts, so the list is the only bridge to Part B
- [ ] PostHog free tier, already wired to an explicit event allowlist — `visit`, `lesson_open`, `challenge_start`, `challenge_pass`, `challenge_fail`, `review_return`, `email_submit`. No autocapture, no session replay, opt-out toggle, DNT respected. Set `VITE_POSTHOG_KEY` on the deploy; unset means it sends nothing
- [ ] Verify the deploy: CSP headers live (a `fetch` from challenge code must fail — see `docs/SANDBOX.md`), zero Google Fonts requests, privacy page reachable, export → clear site data → import round-trips
- [ ] Add OG/social share image, title/meta description, favicon
- [x] README rewritten for four tracks, with the licence split and the env vars
- [x] Landing page carries the 5-step how-it-works (learn → write code → test
      feedback → rate → variant returns), the per-track counts, and the honesty
      note: "Early experiment; the scheduler is FSRS-based and will keep being
      tuned against real usage"

**Definition of done: a URL a stranger can use in 10 seconds with no signup.** (That no-signup, local-first, free property is itself your best marketing hook — lead with it everywhere.)

## Phase 1 — Stack the credits (Week 1–2, ~2 hrs, mostly forms)

Apply in this order. Most accept unincorporated solo founders; Stripe entity only matters at Part B.

| Program                            | Amount                           | Bootstrapped-eligible?                              | Notes                                                                                                                                                     |
| ---------------------------------- | -------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Neon Startup**                   | up to $1,000                     | ✅ (<$1M raised, MVP stage)                         | Directly funds your planned Postgres. 12-mo validity — **apply ~1 month before Part B build, not now**, so credits don't burn while idle                  |
| **PostHog for Startups**           | $50,000 / 1 yr                   | ✅ (<2 yrs old, <$5M)                               | Apply now — replaces free-tier limits immediately                                                                                                         |
| **Microsoft Founders Hub**         | $1k → up to $150k Azure (tiered) | ✅ no funding required                              | Includes Azure OpenAI credits → covers Tier 3 AI layer even if you never host on Azure                                                                    |
| **AWS Activate Founders**          | $1k (up to $5k)                  | ✅                                                  | Needs AWS account on paid-tier plan. Backup compute runway                                                                                                |
| **Google Cloud (pre-funded tier)** | ~$2k                             | ✅                                                  | Third cloud backup; Cloud Run could replace Fly if credits matter more than DX                                                                            |
| **Sentry for Startups**            | discounted/credited plans        | ✅ apply                                            | Free dev tier may suffice for v1 anyway; OSS projects get Sentry free                                                                                     |
| **Anthropic startup program**      | ~$25k API credits                | ⚠️ usually needs partner VC/accelerator affiliation | Park until Tier 3 (AI assist). Same for OpenAI's program                                                                                                  |
| **Vercel for Startups**            | up to $30k                       | ❌ requires partner-VC backing                      | Hobby tier is free and covers Part A + early Part B serverless. Revisit if you ever take money; Vercel AI Accelerator is an application-based alternative |
| **GitHub Accelerator**             | $20k (OSS)                       | Only if open-source                                 | Long shot, zero cost to apply when cycles open                                                                                                            |
| **Stripe / Resend**                | —                                | —                                                   | No programs needed: Stripe is pay-per-txn, Resend free tier (~3k emails/mo) covers v1                                                                     |

**Reality check — budget $0 until approvals land:** treat every credit as conditional; nothing in the launch depends on any application being accepted. Your realistic near-term haul ≈ $1k Neon + $50k PostHog + $1k–5k AWS + $2k GCP + Azure tiers. Combined with the free tiers (Vercel Hobby + Neon Free + Resend + Sentry dev), **Part B v1 can run at ~$0/mo until real scale** — credits are headroom, not a prerequisite. Don't let credit-farming delay launch week.

## Phase 2 — Launch week (Week 2–3, realistically 12–18 hrs: each post is ~30 min to write plus 2–4 hrs of comment presence; HN alone is a half-day)

Sequence matters: soft → hard, so feedback fixes land before the big swings.

1. **Day 1–2 (soft):** DevHunt, Uneed, MicroLaunch, Fazier, Peerlist, SaaSHub, StartupBase, IndieHackers post, AlternativeTo (list as alternative to Anki / Execute Program / Codewars — durable SEO traffic). One boilerplate description, ~10 min each. Fix whatever early users trip on.
2. **Day 3 (Tue–Thu, 9–11am ET): Show HN.** Your single best channel — HN loves free, local-first, no-account, spaced-repetition, "I built this." Post, then stay online 4–6 hrs answering every comment.
3. **Day 4–7: Reddit, one community per day.** r/SideProject first; then r/reactjs, r/vuejs, r/typescript on separate days with that track's native variant (all four tracks are live — see assets file); r/javascript + r/webdev on Showoff Saturday; r/learnjavascript and r/Anki per each sub's self-promo rules — check current rules, keep 9:1 participation. Never post to r/ExperiencedDevs (no self-promo — participate there instead). One per day is the pace that lets you answer every comment.
4. **Day 5: Newsletter submissions** (free, compounding): JavaScript Weekly (submit form on site), React Status, Bytes.dev, Console.dev (free dev-tool submissions), Changelog News tip line. One-paragraph pitch, done in 30 min.
5. **Week 3 (Tue–Thu): Product Hunt.** Launch 12:01am PT. Needs: tagline, 4–6 gallery images/gif, maker first-comment. Line up 5–10 people to genuinely try + comment (no vote rings).

## Phase 3 — Sustained engine (ongoing, fits 2–5 hrs/wk)

The product content **is** the marketing. Each lesson doubles as a distribution asset.

- **Weekly (60–90 min): one article.** Turn a lesson into a post — "Why you forget closures two weeks after learning them," "The microtask question that fails senior interviews." Publish on-site (SEO), cross-post to dev.to + Hashnode with canonical link, end with "test yourself in CodeRetain."
- **2–3×/wk (15 min): quiz posts on X + LinkedIn.** "What does this log?" code snippet → answer thread → app link. Highest engagement format in dev social; every lesson yields 3+ of these.
- **Weekly (20 min): build-in-public update** (X + IndieHackers): users, lessons shipped, what broke. Compounds into an audience for the Part B launch.
- **Daily-ish (10 min): be useful** in r/learnjavascript, Reactiflux Discord, HN threads about learning/interviews. Link only when directly relevant; app in profile.
- **Monthly: mini-relaunch.** New lesson pack → Uneed/directory relaunch, newsletter re-pitch, "v1.x" posts. PH again only at a major milestone (Part B launch).
- **Per track deepening: a fresh launch moment.** All four tracks launched together, so the big-bang splash is spent in launch week — the ongoing news calendar comes from _deepening_: "the React track just tripled" earns a fresh r/reactjs post, a React Status re-pitch, a Reactiflux mention, and an email to that track's voter segment. Your existing course outlines (38-lesson Vue course, the Wave 3 catalog) are the deepening pipeline: each expansion converted into CodeRetain format is a legitimate re-launch in that track's own channels. The waitlist vote decides the order.
- **SEO (background):** interview-prep pages — "JavaScript closures interview questions (interactive)", "Promise execution-order quiz." High-intent queries, weak interactive competition.

## Metrics & the Part B trigger

Track in PostHog + a simple sheet: unique visitors, challenge-start rate, challenge-complete rate, day-7 return, email signups, GitHub stars, newsletter features, credits secured ($).

**Part B triggers, one per feature.** A single "build the backend" threshold bundles five unrelated decisions into one bet. Each piece gets its own gate, and each stays unbuilt until its own gate opens:

| Feature                      | Build it when                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------- |
| Accounts + sync              | people ask to continue on a second device — unprompted, repeatedly              |
| Email review reminders       | people complete sessions but miss their review dates, and the data shows it     |
| Deeper coursework in a track | the free modules in that track get _completed_, and requests come in for more   |
| Server-executed exercises    | something genuinely can't run in the browser — not "it'd be tidier on a server" |
| Payments                     | there's a defined package and people have said yes to buying it                 |

A reasonable composite gate for starting the backend at all: **50 users reviewing across 3 separate weeks, 20 sync/backup requests, and 10 founding-plan yeses.** Reviewing across separate weeks is the load-bearing part — it's the only number that shows the scheduler is doing its job rather than measuring a launch spike.

When a gate opens: activate Neon credits, execute the Part B external-setup checklist (domain, OAuth, Stripe, Resend, Sentry), and the launch email to the list is the day-1 user base.

## Weekly cadence card (~4 hrs)

| Day | 15–90 min                             |
| --- | ------------------------------------- |
| Mon | Quiz post (X/LinkedIn)                |
| Tue | Write weekly article                  |
| Wed | Cross-post article; quiz post         |
| Thu | Community answers (Reddit/Discord)    |
| Fri | Build-in-public update; metrics check |
| Sat | Showoff-Saturday post when relevant   |
