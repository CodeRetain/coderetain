# What the sandbox actually does

Challenge code you write runs in your own browser, in a Web Worker, graded by a
test harness. It is *isolated*, not *sandboxed* in the security-boundary sense —
the word "sandboxed" only shows up in copy once the claims below stay tested.
Here is exactly what's enforced, and where.

## Runtimes: how grading is organized

Grading goes through one protocol — `RuntimeAdapter` in
`src/sandbox/runtime.ts`: `prepare()` warms whatever the runtime needs,
`execute(code, spec)` resolves to one normalized result (per-check pass/fail,
console output, error, timeout, fatal — it never rejects). The store never
talks to a worker directly; a concept's `meta.runtime` names its adapter.

| Runtime | What runs | Where |
| --- | --- | --- |
| `worker-js` | The learner's JS, tests appended | `/sandbox-worker.js` — everything below applies verbatim |
| `typescript` | The real TypeScript compiler type-checks the submission first (strict by default; target/lib per item); only when it is clean does the **emitted** JS execute through the ordinary worker-js sandbox | compiler in `/ts-worker-<hash>.js`, execution in `/sandbox-worker.js` |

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

Planned adapters, most likely in this order: `dom` (a harness page with a real
DOM for vanilla DOM exercises), `react` (mount + interact through that
harness), `vue` (same, Vue). Each arrives as a new `RuntimeId` value and one
adapter; the protocol, the store, and this table's discipline don't change.

## Enforced

| Claim | How | Verified by |
| --- | --- | --- |
| An infinite loop can't hang the page | Host sets a 2s timer and calls `worker.terminate()`; the UI reports "execution terminated at 2s" | `src/sandbox/runner.ts` `run()`; manual: submit `while(true){}` |
| No state leaks between submissions | A fresh `new Worker(url)` per run, terminated on every exit path | `src/sandbox/runner.ts` — `finish()` always terminates |
| Challenge code can't reach the network | `self.fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches` are set to `undefined` before user code runs, **and** the worker's own deploy CSP is `default-src 'none'` — no `connect-src` at all inside the sandbox scope | `src/sandbox/hardening.test.ts`; `public/_headers` |
| A logging loop can't freeze the UI | `mkConsole` caps output at 500 lines and 2000 chars per line, then says it truncated | `src/sandbox/hardening.test.ts` |
| Content stays calibrated | Every one of the 131 graded items is executed on each test run: stub must fail, solution must pass, predict output must match (the count itself is generated — see `docs/counts.generated.md`) | `src/sandbox/selftest.test.ts` |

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
same-origin URL takes its CSP from its *own* response headers instead. So the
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
somebody *else* wrote, this design gets replaced, not patched.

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
   `error TS2322` with a line/column in the dock *and* a red squiggle under
   `n` in the editor — not an `EvalError`, and not a passing run.
