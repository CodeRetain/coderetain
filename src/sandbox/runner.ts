import type { Payload, RunResult } from "./runtime";

// Host side of the worker-js sandbox. Every run gets a fresh Worker:
// terminate() is the only reliable way to kill an infinite loop, so we don't
// reuse them. The store grades through the RuntimeAdapter protocol in
// runtime.ts; this class is the executor behind the 'worker-js' adapter (and
// the execution half of the 'typescript' one).
//
// The worker is a real same-origin file (emitted from WORKER_SRC by the
// sandboxWorkerFile plugin in vite.config.ts), not a Blob URL. Blob workers
// inherit the document's CSP, which bans eval — grading needs new Function,
// so the worker must carry its own script-src 'unsafe-eval' response header,
// and only a worker with its own URL gets its own header. See docs/SANDBOX.md.
export const WORKER_URL = "/sandbox-worker.js";

export type { ExecPayload, TestsPayload, Payload } from "./runtime";

/** The sandbox's result shape — the protocol's normalized RunResult. */
export type ExecResult = RunResult;

export class Sandbox {
  private url: string | null;

  constructor() {
    this.url = WORKER_URL;
  }

  run(payload: Payload, timeoutMs = 2000, signal?: AbortSignal): Promise<ExecResult> {
    const url = this.url;
    return new Promise((resolve) => {
      if (!url || typeof Worker === "undefined") {
        resolve({
          fatal: "sandbox unavailable — Web Workers are blocked in this browser",
        });
        return;
      }
      if (signal?.aborted) {
        resolve({ aborted: true });
        return;
      }
      let w: Worker | null = null;
      let done = false;
      let to: ReturnType<typeof setTimeout> | null = null;
      const finish = (r: ExecResult) => {
        if (done) return;
        done = true;
        if (to) clearTimeout(to);
        signal?.removeEventListener("abort", onAbort);
        if (w) {
          try {
            w.terminate();
          } catch {
            /* already gone */
          }
        }
        resolve(r);
      };
      // withdrawing takes the same path as a timeout: terminate() is the only
      // thing that stops learner code mid-loop, and a fresh Worker per run is
      // exactly what makes that safe to do
      const onAbort = () => finish({ aborted: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      try {
        w = new Worker(url);
      } catch (e) {
        finish({ fatal: "sandbox unavailable: " + (e as Error).message });
        return;
      }
      to = setTimeout(() => finish({ timeout: true }), timeoutMs);
      w.onmessage = (ev) => finish(ev.data as ExecResult);
      w.onerror = (ev) => finish({ fatal: ev.message || "worker error" });
      try {
        w.postMessage(payload);
      } catch (e) {
        finish({ fatal: (e as Error).message });
      }
    });
  }

  // Boot check used after load: if this fails the UI shows the amber warning.
  async probe(): Promise<boolean> {
    const r = await this.run({ mode: "exec", code: 'console.log("ok")' }, 4000);
    return r.ok === true;
  }

  dispose() {
    if (this.url) {
      try {
        URL.revokeObjectURL(this.url);
      } catch {
        /* noop */
      }
      this.url = null;
    }
  }
}
