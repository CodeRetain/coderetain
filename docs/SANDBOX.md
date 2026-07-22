# What the sandbox actually does

Challenge code you write runs in your own browser, in a Web Worker, graded by a
test harness. It is *isolated*, not *sandboxed* in the security-boundary sense —
the word "sandboxed" only shows up in copy once the claims below stay tested.
Here is exactly what's enforced, and where.

## Enforced

| Claim | How | Verified by |
| --- | --- | --- |
| An infinite loop can't hang the page | Host sets a 2s timer and calls `worker.terminate()`; the UI reports "execution terminated at 2s" | `src/sandbox/runner.ts` `run()`; manual: submit `while(true){}` |
| No state leaks between submissions | A fresh `new Worker(url)` per run, terminated on every exit path | `src/sandbox/runner.ts` — `finish()` always terminates |
| Challenge code can't reach the network | `self.fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches` are set to `undefined` before user code runs, **and** the worker's own deploy CSP is `default-src 'none'` — no `connect-src` at all inside the sandbox scope | `src/sandbox/hardening.test.ts`; `public/_headers` |
| A logging loop can't freeze the UI | `mkConsole` caps output at 500 lines and 2000 chars per line, then says it truncated | `src/sandbox/hardening.test.ts` |
| Content stays calibrated | Every one of the 100 graded items is executed on each test run: stub must fail, solution must pass, predict output must match (the count itself is generated — see `docs/counts.generated.md`) | `src/sandbox/selftest.test.ts` |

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
