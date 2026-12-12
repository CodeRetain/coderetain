# CodeRetain

React 18 + Vite 5 + TypeScript (strict), Vitest for unit, Playwright for e2e. npm, no other
package manager.

## Session start

Read `docs/SESSION-STATE.md` before planning any work. It is the 30-second index of what is
done, in flight, and next, and it names the one authoritative plan — read that index first and
you skip re-deriving project state from the logs. If your change alters what it says, update it
in the same PR.

## Commands

```bash
npm run dev                                              # vite dev server
# the gate, must be green before merge — mirrored step for step in .github/workflows/ci.yml
npx vitest run && npx tsc --noEmit && npx tsc -p e2e/tsconfig.json --noEmit && npm run lint && npm run format:check && npm run build
npx vitest run src/sandbox/selftest.test.ts              # content calibration net
npm run test:e2e                                         # playwright on chromium/firefox/webkit; builds itself
npx playwright install chromium firefox webkit           # once per machine, before the first e2e run
npm run generate:counts                                  # regenerates content counts (runs on prebuild)
npm run generate:share-image                             # re-renders public/og.png; not part of the build
npm run format                                           # prettier, write
npm run format:check                                     # prettier, in the gate
```

## Branching (mandatory)

Never commit to `main` and never push it. `main` is the deployable branch, the production host
builds from it, and it moves only through a merged pull request.

1. Branch from up-to-date `main` before touching anything:
   - `feat/<short-name>` new features or behavior changes
   - `fix/<short-name>` bug fixes
   - `content/<short-name>` track/lesson/variant authoring in `src/content/`
   - `chore/<short-name>` tooling, config, docs
2. Keep branches short-lived and single-purpose. One task, one branch. Parallel agent work on
   separate concerns gets separate branches (or worktrees), never a shared catch-all branch.
3. The full gate above must be green on the branch before you push it.
4. Push the branch and open a pull request. Do **not** merge locally, do **not** fast-forward
   `main` yourself, and do **not** push `main` — not for source, not for docs, not for a
   one-line TODO tick. There is no carve-out and no "this one is too small to bother." A change
   too small for a pull request is small enough to wait for one.
5. The pull request merges once its checks pass and it has been reviewed. Delete the branch
   after it lands, then pull `main`.

An agent finishing work leaves a pushed branch and an open pull request. That is the deliverable;
merging is not its call.

This is enforced rather than merely documented: `.githooks/pre-push` rejects any push that would
update `main`. `npm install` points git at it (`prepare` in package.json); if you skipped that,
run `git config core.hooksPath .githooks` once per clone.

## Commit and code style

Commit messages are plain imperative prose describing the why, like the existing history. No
attribution trailers, no generated-by footers, no emoji. Comment code only where the code can't
explain itself. Don't narrate what a line does or restate the diff.

Prettier owns the formatting of everything it isn't told to skip, and `format:check` is in the
gate, so run `npm run format` before committing rather than hand-wrapping. What it skips is
listed with its reason in `.prettierignore`: the two generated files and `index.html`, which are
asserted byte for byte against their generators, and `src/content/tracks/` plus
`src/content/concepts.ts`, which are authored in single quotes and one dense line per item.
Don't reformat those to match the rest of the repo — that convention is deliberate and changing
it is a content decision, not a tooling one.

## Validation

Every code change is incomplete until the full gate passes. `src/sandbox/selftest.test.ts` is the
calibration net: every stub must fail at least one test, every solution must pass all, and every
predict's expected output must match real worker execution.

`npm run test:e2e` is **not** in the gate above. It does run in CI, in its own workflow
(`.github/workflows/e2e.yml`) that is deliberately not a required check — the reasoning for both
halves of that is in `.github/workflows/ci.yml`. A job nobody is required to read still catches
nothing on its own, so run it yourself before opening a PR that touches the scheduler, any
outcome or affordance copy, or the persisted schema. The FSRS migration got called done on a
green `vitest` while nine browser specs were failing. See `docs/REVIEW-FIXES-LOG.md` session 9.

Run it **one worktree at a time, with `CI=1`**:

```bash
CI=1 npm run test:e2e
```

`playwright.config.ts` pins the preview server to port 4173 and sets
`reuseExistingServer: !process.env.CI`. Two worktrees running the suite at once therefore don't
collide loudly — the second silently reuses the first branch's server and runs its specs against
the other branch's build, which is a green run that proves nothing about either. `CI=1` makes
that a port error instead. If you're unsure whether one is already up: `lsof -ti :4173`.

Content on the `dom` runtime is calibrated by `e2e/dom-calibration.spec.ts`, not by the vitest
selftest (node has no layout). Editing a dom-track concept means running
`npm run test:e2e -- dom-calibration` while authoring and the full suite before merge.

## Content quality

Every change to learner-facing text follows `docs/EDITORIAL-STANDARD.md`, which is mandatory, not
advice. A content change is not done when it calibrates: it also needs every technical claim
checked against the shipped runtime versions (the standard's §3 table), a review against the
rubric by someone other than the author with the scores in the pull request, and the before and
after counts from `npm run audit:content`. Technical inaccuracy, or an independent item whose
brief gives away its solution, blocks the merge whatever the score.

## Layout

| Path                                           | Holds                                              |
| ---------------------------------------------- | -------------------------------------------------- |
| `src/content/`                                 | tracks, lessons, variants (authored content)       |
| `src/sandbox/`                                 | worker execution and the content selftest          |
| `src/engine/`                                  | grading and scheduling logic                       |
| `src/components/`, `src/router/`, `src/state/` | UI                                                 |
| `e2e/`                                         | Playwright specs                                   |
| `docs/`                                        | decisions, a11y, privacy, sandbox notes, marketing |

`vite.config.ts.timestamp-*.mjs` files are Vite scratch output. Ignore them, never read them,
delete them if they accumulate.
