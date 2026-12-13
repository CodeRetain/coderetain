# What the sandbox actually does

Challenge code you write runs in your own browser, in a Web Worker, graded by a
test harness. It is _isolated_, not _sandboxed_ in the security-boundary sense —
the word "sandboxed" only shows up in copy once the claims below stay tested.
Here is exactly what's enforced, and where.

## Runtimes: how grading is organized

Grading goes through one protocol — `RuntimeAdapter` in
`src/sandbox/runtime.ts`: `prepare()` warms whatever the runtime needs,
`execute(code, spec)` resolves to one normalized result (per-check pass/fail,
console output, error, timeout, fatal — it never rejects). The store never
talks to a worker directly; a concept's `meta.runtime` names its adapter.

| Runtime      | What runs                                                                                                                                                                                            | Where                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `worker-js`  | The learner's JS, tests appended                                                                                                                                                                     | `/sandbox-worker.js` — everything below applies verbatim                     |
| `typescript` | The real TypeScript compiler type-checks the submission first (strict by default; target/lib per item); only when it is clean does the **emitted** JS execute through the ordinary worker-js sandbox | compiler in `/ts-worker-<hash>.js`, execution in `/sandbox-worker.js`        |
| `react`      | The learner's JSX, transpiled by that same compiler, then mounted and driven through the **real React package** — real reconciler, real hooks, real effect ordering                                  | transpile in `/ts-worker-<hash>.js`, execution in `/fw-worker-<hash>.js`     |
| `vue`        | The learner's code against **real Vue** — real `@vue/reactivity`, the real scheduler, and `template:` compiled by the real `@vue/compiler-dom`                                                       | `/fw-worker-<hash>.js`                                                       |
| `dom`        | The learner's code in a **real document with real layout** — `getComputedStyle`, focus, forms — plus an a11y vocabulary (`axe()`, `nameOf`, `roleOf`) from axe-core and dom-accessibility-api        | transpile in `/ts-worker-<hash>.js`, execution in `/dom-harness-<hash>.html` |

The typescript runtime grades type-level outcomes — expected diagnostic codes
(or none), inferred types of named declarations via the checker's
type-to-string, emitted-JS characteristics — and shows diagnostics the way an
editor would: `label-of.ts(3,36): error TS2769: …`, in the results dock and as
inline markers in the editor itself. Type errors are a failed run: runtime
tests report "not run — fix the type errors first" and nothing executes. All
five TypeScript concepts run on it; two items (`t-exhaust.v4`, `t-unknown.v5`)
are graded by a `diagnostic` expectation alone and carry no runtime tests —
their whole point is that the compiler refuses. Its compiler worker differs
from the sandbox worker in two audited ways:

- `/ts-worker-<hash>.js` is Vite-built (compiler plus its bundled ES lib
  files, ~4.2 MB raw / ~1.0 MB gzipped), **lazy**: fetched the first time a
  typescript-runtime item starts, never in the initial bundle. It stays at the
  root rather than under `/assets/` so the per-path CSP rules can address it,
  and its name carries a content hash so it can be served
  `Cache-Control: public, max-age=31536000, immutable` — the host rules match
  the whole `/ts-worker-*` family. It is kept alive across runs — no learner
  code ever executes in it, and a fresh boot re-parses the whole compiler. A
  type-check that exceeds its 10s budget (a runaway recursive type) gets the
  worker terminated; the next run boots clean. Execution still gets a fresh
  sandbox worker per run, as below.
- Its CSP is `default-src 'none'` with **no** eval allowance — it parses,
  checks, and emits only. `'unsafe-eval'` stays scoped to
  `/sandbox-worker.js` alone. The same network-global shadowing is applied
  inside it; its type environment deliberately has no DOM lib (the sandbox
  has no DOM to type) and declares `console` exactly as the harness injects
  it.

The framework runtimes exist so React and Vue lessons stop being graded
against a model of the framework. What runs is the published package: hooks,
batching, cleanup ordering, Vue's microtask flush and `nextTick` are the
frameworks' own behavior, and an item that asserts on them is asserting on the
real thing. What is _not_ there is a document. React is reconciled through
`react-test-renderer`'s host config and Vue through `createRenderer` — both
frameworks' own documented seams for targeting something other than the DOM —
so assertions read rendered text, props and handlers rather than querying
nodes: `find('button').props.onClick()` is how a lesson fires an event.

One difference from an app matters to content about batching.
`react-test-renderer` mounts a legacy root, the mode React 17's
`ReactDOM.render` used, not `createRoot`. Updates queued inside `act()` are
batched the way `createRoot` batches an event handler, and lessons and items
fire their events inside `act()`. Updates queued outside `act()`, in a timeout
for example, render once per set call here, where `createRoot` would batch
them. Content that teaches batching outside event handlers states it with a
source instead of demonstrating it in this runtime.

That worker is disposable, unlike the compiler's. Learner code executes in it,
a render loop is as easy to write as a `while` loop, and `terminate()` is
still the only thing that stops either — so the framework runtimes keep the
fresh-worker-per-run discipline. Their budget is 4s rather than 2s because the
worker boots a framework before the first line of learner code runs
(`RUNTIME_BUDGET_MS` in `src/sandbox/runtime.ts` is the one place that says so).

Lesson snippets — run and reveal blocks, and the concept example — execute on
the concept's own runtime for the framework runtimes, so a React lesson
demonstrates React. They stay on `worker-js` for `typescript`, whose
contribution is a gate rather than an environment and whose snippets are
deliberately loose JS (`snippetRuntime`, same file).

The dom runtime is the one that could not be a worker: a worker has no
document, and real layout is the entire reason the runtime exists. It is a
same-origin **iframe** loading `/dom-harness-<hash>.html`, fresh per run and
removed on every exit path, positioned off-viewport at a fixed 800×600 inside
an `aria-hidden` container — not `display:none`, which computes no layout.
Submissions and check bodies are transpiled through the shared compiler
worker with a **loop-guard transform**: an iframe shares the main thread, so
`terminate()` has no equivalent there, and the injected deadline checks are
what stop a synchronous loop (see Enforced below, and docs/decisions.md for
why not jsdom). Its page CSP is the framework worker's eval allowance plus
what a page needs that a worker doesn't: its own script chunk (`'self'`) and
the stylesheets `css()` injects (`'unsafe-inline'`) — still no `connect-src`.
Because node has no layout, dom content is **not** calibrated by the vitest
selftest: `e2e/dom-calibration.spec.ts` runs every dom-runtime item through
the real harness page on all three engines instead, under the same
stub-fails/solution-passes contract. No dom-runtime concepts exist yet; the
DOM/CSS/a11y tracks arrive post-launch and consume this runtime.

Migration ran per concept rather than per track, and `meta.runtime` is the
roster. Both framework tracks are done. Every React concept is graded by the
real React and every Vue concept by the real Vue, and the mini-React and
mini-reactivity models they were authored against have been deleted — each one
with the last concept that used it, not before.

What the Vue move cost was mostly timing. The models flushed synchronously, so
several tests asserted things that were true of a model and not of the
scheduler: writes in one tick collapse into a single re-run, and a test that
observes an effect has to `await nextTick()` first. Items that wanted a write
and its consequence side by side now say `{ flush: 'sync' }` or
`watchSyncEffect` in the content itself, which is Vue's own option rather than
a property of the harness.

## Enforced

| Claim                                                   | How                                                                                                                                                                                                                                                                                                                             | Verified by                                                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An infinite loop can't hang the page                    | Host sets a timer at the runtime's budget and calls `worker.terminate()`; the UI reports "execution terminated at 2s" (4s on the framework runtimes)                                                                                                                                                                            | `src/sandbox/runner.ts` `run()` and `runInFreshWorker` in `src/sandbox/fw/adapter.ts`; manual: submit `while(true){}`, or a `setCount` with no dep array                           |
| …including in the dom harness, which has no terminate() | Three layers, honestly named: a transpile-time transform injects a deadline check into every loop body and function preamble (the **sync**-loop guarantee is this transformer, not preemption — an iframe shares the main thread); a parent watchdog at 4s catches async runaways; and the iframe is removed on every exit path | `src/sandbox/dom/loop-guard.test.ts` (the transform, in-process); `e2e/dom-runtime.spec.ts` (a real `while(true){}` dying at the deadline in real browsers, page still responsive) |
| The harness page can't reach the network either         | Same two layers as the workers: the page CSP has no `connect-src`, and the same globals are shadowed before any learner code runs                                                                                                                                                                                               | `src/sandbox/dom/adapter.test.ts` (shadowing); `e2e/sandbox-csp.spec.ts` (the `/dom-harness-*` headers as served)                                                                  |
| No state leaks between submissions                      | A fresh `new Worker(url)` per run, terminated on every exit path — in the framework worker too, where the framework itself is re-booted with it                                                                                                                                                                                 | `src/sandbox/runner.ts` and `src/sandbox/fw/adapter.ts` — `finish()` always terminates                                                                                             |
| Challenge code can't reach the network                  | `self.fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches` are set to `undefined` before user code runs, **and** the worker's own deploy CSP is `default-src 'none'` — no `connect-src` at all inside the sandbox scope. All three workers do this                                      | `src/sandbox/hardening.test.ts`; `public/_headers`                                                                                                                                 |
| A logging loop can't freeze the UI                      | `mkConsole` caps output at 500 lines and 2000 chars per line, then says it truncated                                                                                                                                                                                                                                            | `src/sandbox/hardening.test.ts`                                                                                                                                                    |
| The framework harness grades identically to the JS one  | The framework worker's harness is a TypeScript port of `WORKER_SRC`, not a reuse — the same submissions go through both and every log line, assertion row and error string must match                                                                                                                                           | `src/sandbox/fw/harness.test.ts`                                                                                                                                                   |
| Content stays calibrated                                | Every one of the 152 graded items is executed on each test run: stub must fail, solution must pass, predict output must match (the count itself is generated — see `docs/counts.generated.md`)                                                                                                                                  | `src/sandbox/selftest.test.ts`                                                                                                                                                     |

## The two layers, and why both

CSP is the real boundary but it lives in a response header, so it's absent in
`vite dev`, absent if the host config is dropped, and unenforced by anything
that ignores `worker-src`. Shadowing the globals inside the worker costs seven
lines and covers those gaps. Neither is sufficient alone.

The CSP ships in `public/_headers` — the production host is Cloudflare Pages
(confirmed from live response headers, 2026-07-21). `vercel.json` carries the
same policy for a Vercel deploy and must be kept in sync.

## Why the worker is a file, not a Blob

Grading runs challenge code through `new Function`, which CSP treats as eval.
The document policy bans eval (`script-src 'self'`), and a Blob-URL worker
inherits the document policy — deployed that way, every submission died with
an `EvalError` (found live, 2026-07-21). A worker loaded from its own
same-origin URL takes its CSP from its _own_ response headers instead. So the
worker ships as `/sandbox-worker.js` (emitted from `WORKER_SRC` by the
`sandboxWorkerFile` plugin in `vite.config.ts`) and only that path is served
with `script-src 'unsafe-eval'` — plus `default-src 'none'`, which is stricter
than the page policy. The page itself never allows eval, and `worker-src` no
longer needs `blob:`.

## Not claimed

This is not a security boundary against hostile code, because it doesn't need to
be: the only code that runs is code you typed into your own browser. A worker
shares a process with the page in some browsers, and `new Function` in the worker
is deliberate — it's how challenges are graded. If CodeRetain ever executes code
somebody _else_ wrote, this design gets replaced, not patched.

## Checking it after a deploy

1. Open the deployed site, start any challenge, and submit the stub as-is.
   Expect failing tests — not an `EvalError`. An `EvalError` means the worker
   was served without `'unsafe-eval'` (check the `content-security-policy`
   response header on `/sandbox-worker.js`).
2. Submit `fetch('https://example.com').then(r => console.log(r.status))`.
   Expect a `fetch is not defined` error, and a CSP violation in the console if
   you comment out the shadowing.
3. Submit `while (true) {}`. Expect "execution terminated at 2s" within ~2s and a
   still-responsive page.
4. Submit `for (let i = 0; i < 1e6; i++) console.log(i)`. Expect a truncation
   notice, not a hang.
5. Load the site with DevTools → Network. Expect zero requests to
   `fonts.googleapis.com` or `fonts.gstatic.com`.
6. With Network open, start a TypeScript-track narrowing challenge. Expect
   `/ts-worker-<hash>.js` to be fetched only now, served with
   `content-security-policy: default-src 'none'` and a one-year immutable
   `cache-control`; and submitting `const n: number = 'no';` to show
   `error TS2322` with a line/column in the dock _and_ a red squiggle under
   `n` in the editor — not an `EvalError`, and not a passing run.
7. With Network open, start the React "Stale closures in effects" challenge.
   Expect `/fw-worker-<hash>.js` (plus the compiler chunk, for the JSX) to be
   fetched only now, served with
   `content-security-policy: default-src 'none'; script-src 'unsafe-eval'`;
   the stub to fail on the tick counts rather than on an `EvalError`; and
   deleting a closing tag to show a syntax error with a line/column and an
   editor squiggle, with every check reported "not run".
8. In that same challenge, submit an effect with no dep array that calls
   `setCount(count + 1)`. Expect "execution terminated at 4s" within ~4s and a
   still-responsive page — the render-loop version of check 3.
9. Fetch `/dom-harness-<hash>.html` (the name is in dist/) and check its
   response headers:
   `content-security-policy: default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; frame-ancestors 'self'`
   and a one-year immutable `cache-control`. Once a dom-track challenge
   exists, submit `while (true) {}` in one: expect "execution terminated at
   4s" within ~4s and a still-responsive page — from the injected deadline
   check this time, not a terminate().
