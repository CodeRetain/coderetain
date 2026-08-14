# CodeRetain — Launch Copy (human voice)

_Name is final: CodeRetain. Replace [URL] before posting. Italic notes are instructions to you, not copy._

**One hierarchy, used everywhere — don't improvise synonyms:** CodeRetain has 4
**tracks** (JavaScript 7, React 10, Vue 7, TypeScript 6) holding 30 **concepts**.
Each concept is a lesson, one intro **challenge**, and 2–6 review **variants** —
152 graded items in all. Counts are generated from the content registry
(`docs/counts.generated.md`) — copy numbers from there, never from memory.
State the per-track counts when you state the total; it stops the thing reading
as bigger than it is.

**Positioning, settled (Randall, 2026-07):** retention practice for frontend
developers who have _already learned_ this material — headline direction "Stop
relearning the same frontend concepts". Say the audience plainly: assumes you
know functions, objects, callbacks, components, hooks; refreshers, not first
introductions. Never "learn to code", never complete-instruction framing
("Learn once. Keep it." is retired). "Deep" is claimed only for the six
JavaScript mechanics treated in depth — not as broad coverage. CSS, HTML, and
accessibility tracks do not exist and must not be mentioned anywhere.

**Go-forward positioning, post-pilot (E14, `docs/audience-expansion-plan.md`
§1):** the product direction is broadening to programmers learning a new
language or framework, not just people refreshing what they already know. The
message to carry into copy once that ships:

> **Learn it. Practice it. Keep it.**
> Guided frontend courses for programmers — plus adaptive review that keeps
> the knowledge available when you need it.

Alternate framing: "Frontend knowledge that sticks. New to React, Vue,
TypeScript, or modern JavaScript? Learn through executable practice. Already
experienced? Test out and review only what you're forgetting."

**Do not publish any of this yet.** The guided foundations it promises —
"guided courses," "new to React? learn it here" — don't exist. They're the
pilot, Waves 3–4 of `docs/audience-expansion-plan.md` §5, gated on a Randall
verdict at §6. Until that verdict lands, every template below stays on the
positioning above it (settled 2026-07): retention for developers who've
already learned the material, plus the Test path for people testing out.
Nothing below gets rewritten to promise instruction the product doesn't ship.

---

## How you describe it out loud (reuse everywhere)

**If someone asks what it is:** "It's spaced repetition, but instead of flashcards you're writing actual code. Short refresher, real challenge graded in your browser, and then it keeps bringing the concept back on a spaced-repetition schedule until it sticks. It's for people who've already learned this stuff at least once — it assumes you know functions, callbacks, components, hooks. Four tracks: six JavaScript mechanics in depth, plus React, Vue, and TypeScript starters."

**The pitch behind everything:** "You know how you've learned closures like three times? Everybody has. The problem was never the tutorial — it's that nothing ever scheduled the coming-back. This does."

**Directory fields (character limits force these to be short, but keep them plain):**

- 60 chars: `Retention practice for JS, React, Vue & TS. Real code. Free.`
- 140 chars: `Stop relearning JS, React, Vue & TS: refresher lessons, real code graded in your browser, reviews as memory fades. Free, no account.`

---

## Show HN

**Title:** `Show HN: CodeRetain – spaced repetition for JavaScript mechanics`

**Body:**

> I've "learned" closures probably four or five times now. Every time an interview or some weird stale-value bug comes up, I read the same articles, it all makes sense again, and a few weeks later it's gone again. At some point I stopped blaming myself and started blaming the fact that nothing ever made me come back to the material.
>
> So I built the thing I wanted. You read a short lesson on one concept, then you write actual code for it, and a test harness in an isolated web worker grades it (fresh worker per run, 2-second timeout). Later the concept comes back as a slightly different challenge — sooner while it's shaky, with longer gaps as it holds. It's classic spaced repetition (an FSRS scheduler under the hood), except you're producing code instead of flipping cards.
>
> No account needed. Your code and your progress stay in your browser (localStorage) — the only thing that leaves is a small set of anonymous usage events, with a visible opt-out. It's free.
>
> It launches with four tracks: deep JavaScript (closures and stale values, array-method contracts, promise/microtask ordering, this and call-sites, coercion, hoisting/TDZ), plus starter tracks for React (stale closures in effects, deps arrays, batched updates, refs, effect cleanup, memo), Vue (refs, reactivity loss, computed, watchers, shallow state, flush timing), and TypeScript (the runtime half of narrowing, discriminated unions, exhaustiveness, structural typing). One implementation detail I enjoyed more than expected: the framework challenges grade against tiny in-worker harnesses that mirror React's and Vue's observable semantics — no DOM, no framework bundles, and stale state in a hooks effect really is the closure problem wearing a different hat.
>
> The one thing I'd really like opinions on: do the review variants test the concept without letting you reuse the old answer? That's the whole bet, and it's the part I'm least sure of.

_(Tue–Thu, 9–11am ET. Stay in the comments 4–6 hrs. If it gets little traction, one later re-submit is acceptable. If it gets meaningful traction, don't re-submit for that — wait until there's a substantial development to show.)_

---

## Product Hunt

**Name:** CodeRetain
**Tagline:** `Stop relearning the same frontend concepts`
**Description:** `Retention practice for developers who've learned this before: short refreshers, real code challenges graded right in your browser, and spaced repetition that brings each concept back — sooner when it's shaky, later as it sticks. JS, React, Vue, TypeScript. Free, no account — your code and progress stay in your browser.`

**Maker first comment:**

> Hi, I'm Randall. I made this because I realized I'd learned closures at least four separate times and retained them exactly zero times.
>
> Here's the thing I couldn't find anywhere: flashcard apps are great at scheduling reviews but can't grade real code. Coding practice sites grade real code but never bring anything back. So you either memorize trivia or you solve a problem once and forget it.
>
> CodeRetain does both halves. Quick lesson, then you write actual code that gets graded by tests in an isolated worker (2-second timeout), and then the concept shows up again later as a variant — different enough that you can't coast on memory of the old answer.
>
> No signup, free. Your code and progress stay in your browser.
>
> It launches with four tracks — six JavaScript mechanics treated in depth, plus React, Vue, and TypeScript starters. It assumes you've learned this material before; it refreshes, it doesn't introduce. If you try it today, I'd love to hear how the first session went: where you got stuck, what felt slow, anything that read as broken. First-session reports are worth more to me right now than votes.

**Gallery:** the loop gif (spec below) · a failing test with a hint showing · the review queue · a simple "when reviews come back" diagram.

**Demo GIF spec:** complete a challenge → see it scheduled → cut to a later review _variant_ that visibly differs while testing the same concept. The point is the loop, not the editor: if someone watches it muted they should come away understanding that the thing comes back changed. Use `?demo=1` to jump the clock forward between the second and third beats.

**PH launch-day checklist:**

- [ ] maker profile complete (photo, bio, links) — an empty profile reads as a drive-by
- [ ] draft scheduled several days early, not the night before
- [ ] gallery checked on mobile — that's where most people will see it
- [ ] first comment written and ready to paste at launch
- [ ] every link in the listing clicked and confirmed working
- [ ] a friend on bug-watch for the first few hours
- [ ] no vote solicitation, anywhere, in any form

---

## Reddit

**r/SideProject:**

> **Title:** I kept re-learning JavaScript closures every time I had an interview, so I built a spaced repetition trainer that makes you write real code
> **Body:** Not flashcards — you get a short lesson, then an actual coding challenge that gets graded by tests in an isolated web worker (2-second timeout). Then the concept comes back later as a variant, on a spaced-repetition schedule — sooner when it's shaky, later as it sticks.
>
> No account. Your code and progress stay in your browser (localStorage); the only telemetry is a few anonymous usage events with an opt-out. Free: [URL]
>
> Four tracks at launch: deep JavaScript (closures, array methods, promises, this, coercion, hoisting), plus React, Vue, and TypeScript starters — 30 concepts total, each with a graded challenge and scheduled review variants. Real question for the thread: what do you keep re-learning? I'm collecting the concepts people say they've learned three times and still lose.

**r/javascript / r/webdev (Showoff Saturday):**

> **Title:** [Showoff Saturday] CodeRetain — spaced repetition where you write real JS instead of flipping flashcards (free, no signup)
> **Body:** _(same as above, plus:)_ For the technical folks: it's Vite + React 18 + TypeScript, your code runs in an isolated Web Worker with a test harness and a 2-second execution timeout, and the scheduler is FSRS-based. Happy to get into the weeds on running and grading code in a worker if anyone's curious — the timeout and teardown were more interesting than I expected.

**r/Anki:**

> **Title:** I took the Anki idea and applied it to writing code instead of reviewing cards — would love feedback from people who know spaced-repetition scheduling deeply
> **Body:** Big believer in SRS. My problem: recognizing a concept on a card never translated to producing it in an editor. So I built a trainer where the "card" is a real coding challenge graded by tests, and each review is a _variant_ of the challenge rather than a repeat, so you can't pattern-match. Scheduler is FSRS-based. If anyone here has opinions on how interval math should change when the reviewed item mutates each time — that's the question I'm wrestling with. [URL], free. No account, and your code and progress stay in your browser — there's a small set of anonymous usage events with an opt-out, and nothing else leaves.

**r/learnjavascript:** _no launch post — answer questions well and mention the tool only when it actually answers the question._

**r/reactjs, r/vuejs, r/typescript:** _tracks are live — post these during launch week, ONE community per day so you can actually sit in the comments. You get one launch per community; make each post native to it (that framework's examples only, opening with its most infamous gotcha)._

> **r/reactjs title:** I built spaced repetition for React — stale closures in effects, deps arrays, batching — because reading the docs never made it stick
> **r/vuejs title:** I built spaced repetition for Vue reactivity — refs, destructuring loss, computed caching, flush timing — with challenges graded in-browser
> **r/typescript title:** I built spaced repetition for the runtime half of TypeScript — narrowing, discriminated unions, exhaustiveness — as graded code challenges
> **Body for each:** _(same story structure as r/SideProject, every example from that track. For React, open with the stale closure in useEffect; for Vue, the destructured store that stops updating; for TS, the typeof null branch that swallows null. One technical paragraph on the in-worker harness mirroring the framework's semantics — these communities eat that up.)_

---

## X / Twitter

**Launch thread:**

1. I have learned JavaScript closures at least four times in my life. Not because I'm slow — because nothing ever made me review them. So I built the thing that makes me review them.
2. It works like this: short lesson, then you write real code that gets graded by tests right in your browser. Then the concept comes back later as a slightly different challenge — sooner while it's shaky, later as it sticks.
3. [demo gif]
4. No account. Nothing to install. Your code and progress stay in your browser, and the whole thing is free.
5. Four tracks at launch: six JavaScript mechanics in depth, plus React, Vue, and TypeScript starters — 30 concepts, every one with a graded challenge and review variants that come back on schedule. Which track goes deeper first is decided by what people tell me they keep forgetting.
6. It's here if you want to try it: [URL]. And seriously — reply with the JS concept that refuses to stay in your head. I'm collecting them.

**Quiz post template (2–3×/wk):**

> Quick one. What does this log — and no running it first, that's cheating:
>
> ```js
> for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));
> ```
>
> Answers in the replies. If you got it wrong (or got it right but couldn't say why), there's a short lesson on exactly this: [URL]

_(Rotate: stale closures, `[1,2,3].map(parseInt)`, promise ordering, `reduce` with no initial value, `forEach` + async/await.)_

---

## Newsletter pitch (JavaScript Weekly · React Status · Bytes · Console.dev · Changelog)

> Subject: A spaced-repetition trainer for JS mechanics (free, no account)
>
> Hi — I built something your readers might like, so I figured I'd just send it over.
>
> It's called CodeRetain. The idea: devs don't struggle to learn things like closures or microtask ordering, they struggle to _keep_ them, because nothing schedules the review. So it pairs short lessons with real code challenges (graded by tests in an isolated Web Worker with a 2-second timeout), then brings each concept back as a variant on a spaced-repetition schedule.
>
> No account — your code and progress stay in your browser (a small set of anonymous usage events, with an opt-out, is the only thing that leaves), and it's free: [URL]. It launches with four tracks: six JavaScript mechanics in depth plus React, Vue, and TypeScript starters, aimed at developers who've learned the material before and keep losing it. The framework challenges grade against tiny in-worker harnesses that mirror each framework's observable semantics — happy to write that up if it's a better story than the product.
>
> If the worker isolation or the scheduler internals would make a better story than the product itself, happy to write that up too. Either way, thanks for reading this far.

---

## dev.to / Hashnode article #1

**Title:** "You don't forget JavaScript because you're bad at it. You forget it because nothing made you come back."
**Voice note:** _write it like you'd tell the story at a meetup — open with the specific interview where closures burned you, not with research._
**Outline:** the interview story → "and I'd learned this. multiple times." → forgetting curve in three plain sentences → why Anki didn't fix it for code (recognizing ≠ producing) → what actually worked: writing code on a review schedule → one worked example (the stale-closure challenge and what its day-9 variant looks like) → "I built this into a free tool" (one paragraph, no hard sell, canonical link home).
**Future ones:** "The promise question that keeps failing senior candidates" · "map, forEach, reduce: you keep mixing up what they return, and here's the pattern" · "SM-2 vs FSRS when the flashcard is a coding challenge" · "Running and grading a reader's own code in a Web Worker: timeouts, teardown, and what a CSP actually buys you" _(docs/SANDBOX.md now exists and its claims are tested — this one is cleared to write)_.

---

## Directory boilerplate (Uneed, MicroLaunch, Fazier, DevHunt, Peerlist, SaaSHub, StartupBase, AlternativeTo)

Name: CodeRetain · Category: Developer Tools / Education
Short: the 60-char line. Long: the 140-char line.
AlternativeTo listing (as alternative to Anki, Execute Program, Codewars, Exercism): "Like Anki, except you write real code that gets graded instead of flipping cards. Like Codewars, except it brings problems back on a schedule so they actually stick."
