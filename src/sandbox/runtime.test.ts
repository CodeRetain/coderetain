import { describe, it, expect, vi } from "vitest";
import { WORKER_SRC } from "./worker-src";
import {
  WorkerJsAdapter,
  type Payload,
  type RunResult,
  type RuntimeAdapter,
} from "./runtime";
import { NOT_RUN_TYPE_ERRORS, TypeScriptAdapter } from "./ts/adapter";
import { gradeTs, transpileTsx } from "./ts/grade";
import { FrameworkAdapter } from "./fw/adapter";
import { runFramework } from "./fw/run";

// Protocol conformance for every runtime adapter. worker-js must be a pure
// pass-through over the sandbox (its grading behavior is pinned elsewhere by
// selftest + hardening); typescript must gate execution behind the type-check
// and merge type-level rows with runtime rows; react and vue must execute
// against the real frameworks, which fw/adapter.test.ts covers in depth. Every
// runtime runs in-process here — the workers are thin postMessage shells
// around exactly these functions.

function runWorker(payload: Payload): Promise<RunResult> {
  return new Promise((resolve) => {
    const self = {
      onmessage: null as ((e: { data: Payload }) => void) | null,
      postMessage: resolve as (r: unknown) => void,
    };
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    new Function("self", WORKER_SRC)(self);
    self.onmessage!({ data: payload });
  });
}

const tsAdapter = (runJs: (p: Payload) => Promise<RunResult> = runWorker) =>
  new TypeScriptAdapter({
    compile: (code, spec, fileName) => Promise.resolve(gradeTs(code, spec, fileName)),
    runJs,
  });

const allAdapters = (): RuntimeAdapter[] => [
  new WorkerJsAdapter({ run: runWorker }),
  tsAdapter(),
  new FrameworkAdapter("react", {
    transpile: (code, fileName) => Promise.resolve(transpileTsx(code, fileName)),
    run: runFramework,
  }),
  new FrameworkAdapter("vue", { run: runFramework }),
];

describe("adapter protocol conformance", () => {
  it("every adapter exposes id, prepare, execute, dispose", async () => {
    const adapters = allAdapters();
    expect(adapters.map((a) => a.id)).toEqual([
      "worker-js",
      "typescript",
      "react",
      "vue",
    ]);
    for (const a of adapters) {
      await expect(a.prepare()).resolves.toBeUndefined();
      a.dispose();
    }
  });

  it("every adapter resolves exec mode with logs from real execution", async () => {
    for (const a of allAdapters()) {
      const r = await a.execute("console.log('a', 1 + 1)", { mode: "exec" });
      expect(r.ok, `${a.id} should have run clean`).toBe(true);
      expect(r.logs, `${a.id} should capture logs the same way`).toEqual(["a 2"]);
    }
  });

  it("every adapter grades a failing check the same way", async () => {
    for (const a of allAdapters()) {
      const r = await a.execute("function one() {\n  return 2;\n}", {
        mode: "tests",
        tests: [{ name: "one", code: "assertEqual(one(), 1);" }],
      });
      const row = r.results!.at(-1)!;
      expect([a.id, row.name, row.pass, row.actual, row.expected]).toEqual([
        a.id,
        "one",
        false,
        "2",
        "1",
      ]);
    }
  });
});

describe("worker-js adapter", () => {
  it("passes payloads and results through the sandbox unchanged", async () => {
    const calls: Payload[] = [];
    const result: RunResult = { results: [{ name: "t", pass: true }] };
    const a = new WorkerJsAdapter({
      run: (p) => {
        calls.push(p);
        return Promise.resolve(result);
      },
    });
    const tests = [{ name: "t", code: "check();" }];
    const r = await a.execute("code();", { mode: "tests", tests });
    expect(r).toBe(result); // the sandbox's result object itself, untouched
    await a.execute("code();", { mode: "exec" });
    expect(calls).toEqual([
      { mode: "tests", code: "code();", tests },
      { mode: "exec", code: "code();" },
    ]);
  });

  it("grades editor items through the real worker source", async () => {
    const a = new WorkerJsAdapter({ run: runWorker });
    const r = await a.execute("function one() { return 2; }", {
      mode: "tests",
      tests: [{ name: "one", code: "assertEqual(one(), 1);" }],
    });
    expect(r.results).toHaveLength(1);
    expect(r.results![0].pass).toBe(false);
    expect(r.results![0].actual).toBe("2");
  });
});

describe("typescript adapter", () => {
  it("type-checks, then executes the emitted JS with the item's tests appended", async () => {
    const r = await tsAdapter().execute(
      "function twice(n: number) {\n  return n * 2;\n}",
      {
        mode: "tests",
        tests: [{ name: "doubles", code: "assertEqual(twice(4), 8);" }],
        ts: {
          checks: [
            { kind: "no-errors" },
            { kind: "inferred-type", decl: "twice", expected: "(n: number) => number" },
          ],
        },
      },
    );
    expect(r.results!.map((x) => [x.name, x.pass])).toEqual([
      ["type-check: no errors", true],
      ["inferred type of twice", true],
      ["doubles", true],
    ]);
  });

  it("refuses to execute when type-checking fails: diagnostics shown, tests reported not run", async () => {
    const runJs = vi.fn(runWorker);
    const r = await tsAdapter(runJs).execute("const n: number = 'hi';", {
      mode: "tests",
      tests: [{ name: "t", code: "assertEqual(1, 1);" }],
      fileName: "item.ts",
    });
    expect(runJs).not.toHaveBeenCalled();
    const rows = r.results!;
    expect(rows).toHaveLength(2);
    expect(rows[0].pass).toBe(false);
    expect(rows[0].error).toContain("item.ts(1,7): error TS2322");
    expect(rows[1]).toMatchObject({ name: "t", pass: false, error: NOT_RUN_TYPE_ERRORS });
  });

  it("exec mode refuses the same way: diagnostics as the error, nothing executed", async () => {
    const runJs = vi.fn(runWorker);
    const r = await tsAdapter(runJs).execute("console.log(missingName);", {
      mode: "exec",
    });
    expect(runJs).not.toHaveBeenCalled();
    expect(r.ok).toBe(false);
    expect(r.logs).toEqual([]);
    expect(r.error).toContain("TS2304");
  });

  it("runtime failures still fail after a clean type-check", async () => {
    const r = await tsAdapter().execute(
      "function twice(n: number) {\n  return n + 2;\n}",
      {
        mode: "tests",
        tests: [{ name: "doubles", code: "assertEqual(twice(4), 8);" }],
      },
    );
    const rows = r.results!;
    expect(rows[0]).toMatchObject({ name: "type-check: no errors", pass: true });
    expect(rows[1].pass).toBe(false);
    expect(rows[1].actual).toBe("6");
  });

  it("type-level check failures ride alongside runtime rows when the code still compiles", async () => {
    const r = await tsAdapter().execute(
      "function twice(n: number) {\n  return n * 2;\n}",
      {
        mode: "tests",
        tests: [{ name: "doubles", code: "assertEqual(twice(4), 8);" }],
        ts: {
          checks: [
            { kind: "inferred-type", decl: "twice", expected: "(n: number) => string" },
          ],
        },
      },
    );
    const rows = r.results!;
    expect(rows[0]).toMatchObject({
      pass: false,
      expected: "(n: number) => string",
      actual: "(n: number) => number",
    });
    expect(rows[1]).toMatchObject({ name: "doubles", pass: true });
  });

  it("carries positioned diagnostics on every non-fatal result, so the editor can mark them", async () => {
    const bad = await tsAdapter().execute("const n: number = 'hi';", {
      mode: "tests",
      tests: [{ name: "t", code: "assertEqual(1, 1);" }],
      fileName: "item.ts",
    });
    expect(bad.diagnostics).toHaveLength(1);
    expect(bad.diagnostics![0]).toMatchObject({ code: 2322, line: 1, col: 7, length: 1 });

    const exec = await tsAdapter().execute("console.log(missingName);", { mode: "exec" });
    expect(exec.diagnostics!.map((d) => d.code)).toEqual([2304]);

    // a clean run reports an empty list rather than nothing: that is what
    // clears the markers a previous failing run left behind
    const clean = await tsAdapter().execute("console.log('ok');", { mode: "exec" });
    expect(clean.diagnostics).toEqual([]);
    const cleanTests = await tsAdapter().execute("function f() {\n  return 1;\n}", {
      mode: "tests",
      tests: [{ name: "t", code: "assertEqual(f(), 1);" }],
    });
    expect(cleanTests.diagnostics).toEqual([]);
  });

  it("worker-js reports no diagnostics at all — it never compiles anything", async () => {
    const r = await new WorkerJsAdapter({ run: runWorker }).execute("console.log(1);", {
      mode: "exec",
    });
    expect(r.diagnostics).toBeUndefined();
  });

  it("compiler infrastructure failures surface as fatal, not as grading output", async () => {
    const a = new TypeScriptAdapter({
      compile: () =>
        Promise.resolve({
          fatal: "boom",
          diagnostics: [],
          checks: [],
          typesOk: false,
          emitted: null,
        }),
      runJs: runWorker,
    });
    const r = await a.execute("const x = 1;", { mode: "tests", tests: [] });
    expect(r).toEqual({ fatal: "boom" });
  });
});
