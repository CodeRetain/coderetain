# CodeRetain — project instructions

## Branching (mandatory)

Never commit code changes directly to `main`. `main` is the deployable branch — the production host builds from it.

For every change:

1. Branch from up-to-date `main` before touching code:
   - `feat/<short-name>` new features or behavior changes
   - `fix/<short-name>` bug fixes
   - `content/<short-name>` track/lesson/variant authoring in `src/content/`
   - `chore/<short-name>` tooling, config, docs
2. Keep branches short-lived and single-purpose. One task, one branch. Parallel
   agent work on separate concerns gets separate branches (or worktrees), never
   a shared catch-all branch.
3. Before merging, the full gate must be green on the branch:
   `npx vitest run && npx tsc --noEmit && npm run lint && npm run build`
4. Merge to `main` only after the gate passes (fast-forward is fine), then
   delete the branch. Push `main` after merging.
5. Exceptions allowed directly on `main`: TODO.md checkbox ticks and pure-docs
   edits (README, docs/, this file). Anything under `src/` always goes through
   a branch.

## Commit and code style

Commit messages are plain imperative prose describing the why, like the
existing history. No attribution trailers, no generated-by footers, no
emoji. Comment code only where the code can't explain itself; don't
narrate what a line does or restate the diff.

## Validation

Every code change is incomplete until the full gate above passes. The content
selftest (`src/sandbox/selftest.test.ts`) is the calibration net: every stub
must fail at least one test, every solution must pass all, every predict's
expected output must match real worker execution.
