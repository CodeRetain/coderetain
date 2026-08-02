# CodeRetain

React 18 + Vite 5 + TypeScript (strict), Vitest for unit, Playwright for e2e. npm, no other
package manager.

## Commands

```bash
npm run dev                                              # vite dev server
# the gate, must be green before merge — mirrored step for step in .github/workflows/ci.yml
npx vitest run && npx tsc --noEmit && npx tsc -p e2e/tsconfig.json --noEmit && npm run lint && npm run build
npx vitest run src/sandbox/selftest.test.ts              # content calibration net
npm run test:e2e                                         # playwright on chromium/firefox/webkit; builds itself
npx playwright install chromium firefox webkit           # once per machine, before the first e2e run
npm run generate:counts                                  # regenerates content counts (runs on prebuild)
npm run format                                           # prettier
```

## Branching (mandatory)

Never commit code changes directly to `main`. `main` is the deployable branch and the production
host builds from it.

1. Branch from up-to-date `main` before touching code:
   - `feat/<short-name>` new features or behavior changes
   - `fix/<short-name>` bug fixes
   - `content/<short-name>` track/lesson/variant authoring in `src/content/`
   - `chore/<short-name>` tooling, config, docs
2. Keep branches short-lived and single-purpose. One task, one branch. Parallel agent work on
   separate concerns gets separate branches (or worktrees), never a shared catch-all branch.
3. The full gate above must be green on the branch before merging.
4. Merge to `main` only after the gate passes (fast-forward is fine), then delete the branch.
   Push `main` after merging.
5. Allowed directly on `main`: TODO.md checkbox ticks and pure-docs edits (README, `docs/`,
   this file). Anything under `src/` always goes through a branch.

## Commit and code style

Commit messages are plain imperative prose describing the why, like the existing history. No
attribution trailers, no generated-by footers, no emoji. Comment code only where the code can't
explain itself. Don't narrate what a line does or restate the diff.

## Validation

Every code change is incomplete until the full gate passes. `src/sandbox/selftest.test.ts` is the
calibration net: every stub must fail at least one test, every solution must pass all, and every
predict's expected output must match real worker execution.

`npm run test:e2e` is **not** in the gate above and **not** in CI. That's deliberate and the
reasoning is in `.github/workflows/ci.yml`, but it means you have to run it yourself. Do that
before opening a PR that touches the scheduler, any outcome or affordance copy, or the persisted
schema. The FSRS migration got called done on a green `vitest` while nine browser specs were
failing. See `docs/REVIEW-FIXES-LOG.md` session 9.

## Layout

| Path | Holds |
|------|-------|
| `src/content/` | tracks, lessons, variants (authored content) |
| `src/sandbox/` | worker execution and the content selftest |
| `src/engine/` | grading and scheduling logic |
| `src/components/`, `src/router/`, `src/state/` | UI |
| `e2e/` | Playwright specs |
| `docs/` | decisions, a11y, privacy, sandbox notes, marketing |

`vite.config.ts.timestamp-*.mjs` files are Vite scratch output. Ignore them, never read them,
delete them if they accumulate.
