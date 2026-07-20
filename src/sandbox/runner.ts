import type { NamedTest, TestResult } from "../types";
import { WORKER_SRC } from "./worker-src";

// Host side of the sandbox. Every run gets a fresh Worker: terminate() is the
// only reliable way to kill an infinite loop, so we don't reuse them.

export type ExecPayload = { mode: "exec"; code: string };
export type TestsPayload = { mode: "tests"; code: string; tests: NamedTest[] };
export type Payload = ExecPayload | TestsPayload;

export interface ExecResult {
  ok?: boolean;
  logs?: string[];
  error?: string;
  results?: TestResult[];
  timeout?: boolean;
  fatal?: string;
}

export class Sandbox {
  private url: string | null;

  constructor() {
    try {
      this.url = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
    } catch {
      this.url = null;
    }
  }

  run(payload: Payload, timeoutMs = 2000): Promise<ExecResult> {
    const url = this.url;
    return new Promise((resolve) => {
      if (!url || typeof Worker === "undefined") {
        resolve({ fatal: "sandbox unavailable — Web Workers are blocked in this browser" });
        return;
      }
      let w: Worker | null = null;
      let done = false;
      let to: ReturnType<typeof setTimeout> | null = null;
      const finish = (r: ExecResult) => {
        if (done) return;
        done = true;
        if (to) clearTimeout(to);
        if (w) {
          try {
            w.terminate();
          } catch {
            /* already gone */
          }
        }
        resolve(r);
      };
      try {
        w = new Worker(url);
      } catch (e) {
        resolve({ fatal: "sandbox unavailable: " + (e as Error).message });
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
