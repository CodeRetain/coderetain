import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Opting back in after opting out. The client loads lazily, so the choice can
// land before the load starts, while it is in flight, or after it resolved
// to nothing because the learner was opted out at that moment. In every one
// of those, opting back in has to end with a client that sends.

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
let idle: Array<() => void>;

async function load() {
  vi.resetModules();
  return import("./analytics");
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  capture.mockClear();
  phInit.mockClear();
  store = new Map();
  idle = [];
  vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  // idle callbacks queue until the test runs them, so the order of "opt out"
  // and "client loads" is the test's to choose
  vi.stubGlobal("window", {
    requestIdleCallback: (cb: () => void) => void idle.push(cb),
    addEventListener: vi.fn(),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("opting back in", () => {
  it("after opting out before the client ever loaded", async () => {
    const a = await load();
    a.init();
    a.setOptOut(true);
    for (const cb of idle) cb(); // the idle load sees the opt-out and skips
    await settle();
    expect(phInit).not.toHaveBeenCalled();

    a.setOptOut(false);
    a.track("lesson_open");
    await vi.waitFor(() => expect(phInit).toHaveBeenCalledTimes(1), { timeout: 500 });
    expect(capture).toHaveBeenCalledWith("lesson_open", {});
  });

  it("after opting out while the client was still loading", async () => {
    const a = await load();
    a.init();
    for (const cb of idle) cb(); // load starts
    a.setOptOut(true); // ...and resolves to nothing, since this landed first
    await settle();
    expect(phInit).not.toHaveBeenCalled();

    a.setOptOut(false);
    a.track("lesson_open");
    await vi.waitFor(() => expect(phInit).toHaveBeenCalledTimes(1), { timeout: 500 });
    expect(capture).toHaveBeenCalledWith("lesson_open", {});
  });

  it("does not switch a loaded client back on while Do Not Track is set", async () => {
    // the client is cached once it loads, so an opt-in that went straight to
    // it would resume capture whatever isEnabled() now says
    const posthog = (await import("posthog-js")).default;
    vi.mocked(posthog.opt_in_capturing).mockClear();
    const a = await load();
    a.init();
    for (const cb of idle) cb();
    await vi.waitFor(() => expect(phInit).toHaveBeenCalledTimes(1), { timeout: 500 });
    a.setOptOut(true);
    await settle();

    vi.stubGlobal("navigator", { doNotTrack: "1" });
    a.setOptOut(false);
    await settle();
    expect(posthog.opt_in_capturing).not.toHaveBeenCalled();
    a.track("lesson_open");
    expect(capture).not.toHaveBeenCalled();
  });

  it("an opt-out still stops a client that had already loaded", async () => {
    const posthog = (await import("posthog-js")).default;
    const a = await load();
    a.init();
    for (const cb of idle) cb();
    await vi.waitFor(() => expect(phInit).toHaveBeenCalledTimes(1), { timeout: 500 });

    a.setOptOut(true);
    await settle();
    expect(posthog.opt_out_capturing).toHaveBeenCalled();
    a.track("lesson_open");
    expect(capture).not.toHaveBeenCalled();
  });
});
