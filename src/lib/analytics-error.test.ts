import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// trackError at the seam where it meets the rest of analytics: the dedupe must
// not become a way to send something in a session that sends nothing.

const capture = vi.fn();
const phInit = vi.fn();
vi.mock("posthog-js", () => ({
  default: {
    init: phInit,
    capture,
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
  },
}));

let store: Map<string, string>;

/** Fresh module state per test — `started` and the limiter are module-level. */
async function load() {
  vi.resetModules();
  return import("./analytics");
}

/** init() only arms analytics; the client arrives behind a dynamic import on an
 * idle callback, and the events raised meanwhile sit in a buffer. Tests that
 * assert on captures wait for the client itself rather than for a fixed number
 * of ticks, which is a race the module loader wins often enough to matter. */
async function started(a: Awaited<ReturnType<typeof load>>) {
  a.init();
  await vi.waitFor(() => expect(phInit).toHaveBeenCalled());
}

beforeEach(() => {
  capture.mockClear();
  phInit.mockClear();
  store = new Map();
  vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  // A window with a same-tick idle callback, so the deferred client lands
  // inside the test instead of never — node has no window at all.
  vi.stubGlobal("window", {
    requestIdleCallback: (cb: () => void) => void cb(),
    addEventListener: vi.fn(),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const boom = () => {
  const e = new Error("boom");
  e.stack = "Error: boom\n    at render (/assets/index.js:1:1)";
  return e;
};

describe("trackError", () => {
  it("sends a capped number of events for a crash loop, each carrying a count", async () => {
    const a = await load();
    await started(a);
    for (let i = 0; i < 200; i++) a.trackError(boom());

    expect(capture).toHaveBeenCalledTimes(3);
    for (const call of capture.mock.calls) expect(call[0]).toBe("client_error");
    expect(capture.mock.calls.map((c) => c[1].bucket)).toEqual(["1", "2", "3"]);
  });

  it("sends nothing but the allowlisted bucket — no message, no stack", async () => {
    const a = await load();
    await started(a);
    a.trackError(boom());
    expect(capture).toHaveBeenCalledWith("client_error", { bucket: "1" });
  });

  it("keeps the cap when a loop crashes before the deferred client lands", async () => {
    const a = await load();
    a.init(); // deliberately not awaited: the client is still in flight
    for (let i = 0; i < 200; i++) a.trackError(boom());
    expect(capture).not.toHaveBeenCalled();

    // buffered, then flushed in order — the cap is the limiter's, not the
    // buffer's, so deferring the client must not change what goes out
    await vi.waitFor(() => expect(capture).toHaveBeenCalledTimes(3));
    expect(capture.mock.calls.map((c) => c[1].bucket)).toEqual(["1", "2", "3"]);
  });

  it("stays silent for an opted-out session", async () => {
    const a = await load();
    await started(a);
    a.setOptOut(true);
    capture.mockClear();
    for (let i = 0; i < 50; i++) a.trackError(boom());
    expect(capture).not.toHaveBeenCalled();
  });

  it("stays silent under Do Not Track", async () => {
    vi.stubGlobal("navigator", { doNotTrack: "1" });
    const a = await load();
    a.init();
    expect(a.isEnabled()).toBe(false);
    for (let i = 0; i < 50; i++) a.trackError(boom());
    expect(capture).not.toHaveBeenCalled();
  });

  it("stays silent with no PostHog key, which is every local build", async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "");
    const a = await load();
    a.init();
    a.trackError(boom());
    expect(capture).not.toHaveBeenCalled();
  });
});
