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
| Challenge code can't reach the network | `self.fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches` are set to `undefined` before user code runs, **and** the deploy CSP pins `connect-src` to self plus PostHog | `src/sandbox/hardening.test.ts`; `vercel.json` |
| A logging loop can't freeze the UI | `mkConsole` caps output at 500 lines and 2000 chars per line, then says it truncated | `src/sandbox/hardening.test.ts` |
| Content stays calibrated | Every one of the 69 items is executed on each test run: stub must fail, solution must pass, predict output must match | `src/sandbox/selftest.test.ts` |

## The two layers, and why both

CSP is the real boundary but it lives in a response header, so it's absent in
`vite dev`, absent if the host config is dropped, and unenforced by anything
that ignores `worker-src`. Shadowing the globals inside the worker costs seven
lines and covers those gaps. Neither is sufficient alone.

The CSP ships in `vercel.json`. On Netlify or Cloudflare Pages the same policy
goes in `public/_headers` instead — same directives, different file.

## Not claimed

This is not a security boundary against hostile code, because it doesn't need to
be: the only code that runs is code you typed into your own browser. A worker
shares a process with the page in some browsers, and `new Function` in the worker
is deliberate — it's how challenges are graded. If CodeRetain ever executes code
somebody *else* wrote, this design gets replaced, not patched.

## Checking it after a deploy

1. Open the deployed site, start any challenge.
2. Submit `fetch('https://example.com').then(r => console.log(r.status))`.
   Expect a `fetch is not defined` error, and a CSP violation in the console if
   you comment out the shadowing.
3. Submit `while (true) {}`. Expect "execution terminated at 2s" within ~2s and a
   still-responsive page.
4. Submit `for (let i = 0; i < 1e6; i++) console.log(i)`. Expect a truncation
   notice, not a hang.
5. Load the site with DevTools → Network. Expect zero requests to
   `fonts.googleapis.com` or `fonts.gstatic.com`.
