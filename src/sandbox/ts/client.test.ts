import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { acquireTsClient, TYPECHECK_TIMEOUT_MS } from "./adapter";

// The shared compiler worker's refcount, at the moment the last holder lets
// go while a request is still in flight.

/** A worker that takes requests and never answers them. */
class SilentWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  postMessage() {}
  terminate = vi.fn();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", SilentWorker);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("releasing the compiler worker", () => {
  it("answers a request still in flight at once, instead of ten seconds later as a runaway type", async () => {
    const client = acquireTsClient();
    let settled: { fatal?: string } | null = null;
    void client.compile("const x = 1;", undefined, undefined).then((r) => (settled = r));

    client.release();
    await Promise.resolve();
    expect(settled).not.toBeNull();
    expect(settled!.fatal).not.toMatch(/longer than/);

    // and nothing is left ticking toward a second answer
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(TYPECHECK_TIMEOUT_MS);
  });
});
