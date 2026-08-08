# CodeRetain

Retention practice for frontend developers who have learned the concepts
before. You read a short refresher on one concept, solve a real challenge
that's graded by tests in your browser, and then the app brings the concept
back as _review variants_ — different code, same idea — on a schedule that
stretches as your recall holds up.

The idea: most "I know this" knowledge is fragile. You read about the microtask
queue once, nod, and lose the ordering a week later. Spaced repetition is the
boring fix. CodeRetain applies it to code you write rather than flashcards you
flip.

Two scope statements, so nothing oversells. It assumes you know functions,
objects, callbacks, components, and hooks — the lessons are refreshers for
material you have met, not first introductions. And it doesn't aim for
coverage: the JavaScript track is deep treatments of six mechanics, and the
framework tracks are starter sets aimed at each framework's classic failure
modes.

No account. Your code and progress stay in your browser. Limited anonymous usage
stats help improve the lessons — opt out anytime, and see `docs/PRIVACY.md` or
the in-app privacy page for exactly what's collected.

![the challenge screen](docs/challenge.png)

## What's in it

30 concepts across 4 tracks, 152 graded items. These numbers are generated from
the content registry (`npm run generate:counts` →
`src/content/counts.generated.ts` and `docs/counts.generated.md`); a test fails
if this section drifts from the registry.

| Track      | Concepts | Items | What it covers                                                                                                           |
| ---------- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| JavaScript | 7        | 36    | six mechanics treated in depth — closures, array-method contracts, promises & microtasks, `this`, coercion, hoisting/TDZ |
| React      | 10       | 45    | starter set: hooks, renders, and the closure problem in a new outfit, with a checkpoint closing every section            |
| Vue        | 7        | 37    | starter set: refs, reactivity, and where it silently disconnects                                                         |
| TypeScript | 6        | 34    | starter set: what the types actually do at runtime, graded by the real compiler                                          |

Each concept is a lesson, one intro challenge, and 2–6 review variants; 43 of
the 152 items are predict-the-output. Track counts include the checkpoints: one
cumulative checkpoint per track, plus a section checkpoint closing each React
section. CSS, HTML, and accessibility tracks exist only as outlines — the DOM
harness they need is built (`docs/SANDBOX.md`), the curriculum is not.

## Run it

```
npm install
npm run dev
```

`npm test` runs the scheduler unit tests, the export/import round-trip, the
sandbox hardening checks, and the content self-test — which executes every one
of the 152 items and asserts every stub fails its suite, every solution passes, and every
predicted output matches what actually runs. That last one is the regression net
for content edits. `npm run build` regenerates the content counts and produces
the static bundle; `npm run analyze` does the same and writes a chunk treemap to
`dist/stats.html`. The editor, the analytics client, and the TypeScript compiler
are separate chunks fetched on demand — see `docs/decisions.md`.

Optional environment variables, all off by default:

| Variable              | Effect when unset                      |
| --------------------- | -------------------------------------- |
| `VITE_POSTHOG_KEY`    | analytics is a complete no-op          |
| `VITE_POSTHOG_HOST`   | defaults to `https://us.i.posthog.com` |
| `VITE_TALLY_FORM_URL` | the email prompt never renders         |
| `VITE_REPO_URL`       | the footer's source link is hidden     |

Append `?demo=1` to get the time-travel clock and the wipe button, which are
useful for recording the loop but aren't part of the shipped UI.

## How the code runs

Challenge code runs in a Web Worker with a 2-second execution timeout, in a
fresh worker per submission, with the networking globals shadowed and a CSP that
pins `connect-src` to this origin. `docs/SANDBOX.md` lists each guarantee next
to the code that enforces it. It's isolation for your own benefit, not a
security boundary against hostile code — the only code that runs is code you
typed yourself.

## Layout

- `src/engine` — the review scheduler, pure functions, no React. FSRS-6.
- `src/sandbox` — the worker that runs and grades code off the main thread.
- `src/content` — the curriculum, one file per track. **Separately licensed.**
- `src/state` — the store, localStorage persistence, export/import.
- `src/components` — home / lesson / challenge / skill-map / privacy views.

Decisions worth remembering are in `docs/decisions.md`.

## Licence

Mixed, deliberately. The code is MIT. The curriculum under `src/content/` is all
rights reserved — source-visible so the app builds and the grading can be
audited, not licensed for reuse. See `LICENSE` and `src/content/LICENSE`.
