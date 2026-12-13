import { describe, it, expect, vi } from "vitest";
import type { RunResult } from "../runtime";
import { NOT_RUN_SYNTAX_ERRORS } from "../fw/adapter";
import type { TsTranspileReply } from "../ts/grade";
import { transpileTsx } from "../ts/grade";
import { DomAdapter } from "./adapter";
import { shadowNetworkGlobals } from "./shadow";

// Host logic of the dom runtime with a faked runner, the way runtime.test.ts
// and fw/adapter.test.ts cover their hosts: composition, refusal, withdrawal
// and diagnostics are main-thread decisions and node proves them. The iframe
// half only exists in a browser — e2e/dom-runtime.spec.ts proves it there.

const ok = (code: string): TsTranspileReply => ({ code, diagnostics: [] });
const broken: TsTranspileReply = {
  code: null,
  diagnostics: [
    {
      code: 1005,
      message: "')' expected.",
      line: 1,
      col: 9,
      length: 1,
      formatted: "main.js(1,9): error TS1005: ')' expected.",
    },
  ],
};

const mkAdapter = (overrides?: {
  transpile?: (code: string, fileName: string | undefined) => Promise<TsTranspileReply>;
  run?: (payload: unknown, signal?: AbortSignal) => Promise<RunResult>;
}) => {
  const run = vi.fn(
    overrides?.run ?? ((() => Promise.resolve({ ok: true, logs: [] })) as never),
  );
  const transpile = vi.fn(
    overrides?.transpile ??
      ((code: string, fileName: string | undefined) =>
        Promise.resolve(transpileTsx(code, fileName, true))),
  );
  return { adapter: new DomAdapter({ transpile, run }), run, transpile };
};

describe("DomAdapter", () => {
  it("transpiles the submission and every check body, then runs the guarded code", async () => {
    const { adapter, run, transpile } = mkAdapter();
    const r = await adapter.execute("for (let i = 0; i < 3; i++) root.append('x');", {
      mode: "tests",
      tests: [
        {
          name: "appends three",
          code: "const count = () => root.childNodes.length; assertEqual(count(), 3);",
        },
      ],
    });
    expect(r.diagnostics).toEqual([]);
    expect(transpile).toHaveBeenCalledTimes(2);
    const payload = run.mock.calls[0][0] as {
      mode: string;
      code: string;
      tests: Array<{ name: string; code: string }>;
    };
    expect(payload.mode).toBe("tests");
    expect(payload.tests[0].name).toBe("appends three");
    // the guard travelled with both halves — into the submission's loop and
    // the check's function preamble
    expect(payload.code).toContain("__crDeadline");
    expect(payload.tests[0].code).toContain("__crDeadline");
  });

  it("refuses a submission that will not parse: diagnostics, not-run rows, nothing executed", async () => {
    const { adapter, run } = mkAdapter({ transpile: () => Promise.resolve(broken) });
    const r = await adapter.execute("root.append(", {
      mode: "tests",
      tests: [{ name: "never runs", code: "assertEqual(1, 1);" }],
    });
    expect(run).not.toHaveBeenCalled();
    expect(r.diagnostics).toHaveLength(1);
    expect(r.results).toEqual([
      { name: "never runs", pass: false, error: NOT_RUN_SYNTAX_ERRORS },
    ]);
  });

  it("reports a check that will not compile as a content defect, not a learner failure", async () => {
    const { adapter, run } = mkAdapter({
      transpile: (code) => Promise.resolve(code === "good" ? ok("good") : broken),
    });
    const r = await adapter.execute("good", {
      mode: "tests",
      tests: [{ name: "authored wrong", code: "oops(" }],
    });
    expect(run).not.toHaveBeenCalled();
    expect(r.fatal).toContain('the check "authored wrong" could not be compiled');
  });

  it("resolves aborted before any work when the signal is already withdrawn", async () => {
    const { adapter, run, transpile } = mkAdapter();
    const ctl = new AbortController();
    ctl.abort();
    const r = await adapter.execute("x", { mode: "exec" }, ctl.signal);
    expect(r).toEqual({ aborted: true });
    expect(transpile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("drops a result whose signal was withdrawn mid-run", async () => {
    const ctl = new AbortController();
    const { adapter } = mkAdapter({
      run: () => {
        ctl.abort();
        return Promise.resolve({ aborted: true });
      },
    });
    const r = await adapter.execute("x", { mode: "exec" }, ctl.signal);
    expect(r).toEqual({ aborted: true });
  });

  it("passes an infrastructure fatal through untouched", async () => {
    const { adapter } = mkAdapter({
      transpile: () =>
        Promise.resolve({ fatal: "the compiler worker is not answering" } as never),
    });
    const r = await adapter.execute("x", { mode: "exec" });
    expect(r.fatal).toBe("the compiler worker is not answering");
  });

  it("attaches the (empty) diagnostics to a clean run, clearing stale editor markers", async () => {
    const { adapter } = mkAdapter();
    const r = await adapter.execute("root.textContent = 'x';", { mode: "exec" });
    expect(r.diagnostics).toEqual([]);
  });
});

describe("harness-page shadowing (the workers' hardening, page edition)", () => {
  it("sets every network global to undefined", () => {
    const scope: Record<string, unknown> = {
      fetch: () => Promise.resolve(),
      XMLHttpRequest: function XHR() {},
      WebSocket: function WS() {},
      EventSource: function ES() {},
      importScripts: () => {},
      indexedDB: {},
      caches: {},
    };
    shadowNetworkGlobals(scope);
    for (const k of Object.keys(scope)) expect(scope[k]).toBeUndefined();
  });

  it("leaves no way back to a shadowed global: not by delete, not through the prototype", () => {
    const proto = {};
    Object.defineProperty(proto, "fetch", {
      value: () => Promise.resolve(),
      writable: true,
      configurable: true,
    });
    const scope = Object.create(proto) as Record<string, unknown>;
    shadowNetworkGlobals(scope);
    expect(Reflect.deleteProperty(scope, "fetch")).toBe(false);
    expect(scope.fetch).toBeUndefined();
    expect((proto as Record<string, unknown>).fetch).toBeUndefined();
  });

  it("falls back to plain assignment when defineProperty is refused", () => {
    const scope: Record<string, unknown> = {};
    Object.defineProperty(scope, "fetch", {
      value: () => Promise.resolve(),
      writable: true,
      configurable: false,
    });
    shadowNetworkGlobals(scope);
    expect(scope.fetch).toBeUndefined();
  });
});
