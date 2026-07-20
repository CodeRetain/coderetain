# CodeRetain

A tiny spaced-repetition trainer for JavaScript mechanics. You learn a concept
(closures, array-method return contracts, the microtask queue), solve a
sandboxed challenge, and then the app schedules review variants as your memory
hardens. Everything runs and grades locally — no accounts, state lives in your
browser.

The idea: most "I know this" JS knowledge is actually fragile. You read about
the microtask queue once, nod, and forget the ordering a week later. Spaced
repetition is the boring, proven fix — recall it just as you're about to forget,
and the interval stretches each time. CodeRetain applies that to *code you write*
rather than flashcards you flip.

![the challenge screen](docs/challenge.png)

## Run it

```
npm install
npm run dev
```

`npm test` runs the scheduler unit tests and the content self-test (every stub
must fail its suite, every solution must pass — the regression net for content
edits). `npm run build` produces the static bundle.

## Layout

- `src/engine` — the review scheduler, pure functions, no React.
- `src/sandbox` — the Web Worker that runs and grades user code off the main thread.
- `src/content` — the concepts, ported verbatim; calibrated so stubs fail and solutions pass.
- `src/state` — the app store + localStorage persistence.
- `src/components` — home / lesson / challenge / skill-map views.

Migrated out of a single-file prototype (kept at `public/legacy.html` during the
move, since deleted). Decisions worth remembering are in `docs/decisions.md`.
