import { describe, it, expect } from "vitest";
import { WORKER_SRC } from "../worker-src";
import type { Payload, RunResult } from "../runtime";
import { MAX_LOGS, MAX_LOG_CHARS } from "./harness";
import { runFramework } from "./run";

// The framework harness is a port of the worker-js one, not a reuse of it —
// WORKER_SRC is a self-contained ES5 string for a classic worker and the
// framework worker is a bundled module worker. This file is what makes the
// duplication safe: the same submissions go through both, and the logs, the
// assertion rows and the thrown-error strings have to come out identical.
// A change to either formatter that the other doesn't get fails here.
//
// The framework side runs on the vue binding because these samples use no
// framework API at all; the harness is what is under test, not the runtime.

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

const runFw = (payload: Payload): Promise<RunResult> =>
  payload.mode === "exec"
    ? runFramework({ mode: "exec", framework: "vue", code: payload.code, tests: [] })
    : runFramework({
        mode: "tests",
        framework: "vue",
        code: payload.code,
        tests: payload.tests,
      });

const SAMPLES: Array<[string, string]> = [
  ["primitives", "console.log('s', 1, true, false, null, undefined)"],
  ["negative zero and NaN", "console.log(-0, 0 / 0, Infinity)"],
  ["bigint and symbol", "console.log(10n, Symbol('tag'))"],
  ["arrays nest and quote their strings", "console.log([1, 'a', [2, 'b'], null])"],
  [
    "objects print their own keys",
    "console.log({ a: 1, b: 'x', c: [1, 2], d: undefined })",
  ],
  [
    "functions print by name",
    "console.log(function named() {}, function () {}, (x) => x)",
  ],
  ["errors print name and message", "console.log(new TypeError('bad shape'))"],
  ["promises are not awaited", "console.log(Promise.resolve(1))"],
  ["depth is capped at four", "console.log({ a: { b: { c: { d: { e: { f: 1 } } } } } })"],
  ["a thrown error ends the run", "console.log('before'); null.x;"],
  ["a thrown non-error still ends it", "throw { code: 7 };"],
  [
    "strings pass through bare, values do not",
    "console.log('a b'); console.log(['a b']);",
  ],
];

describe("framework harness matches the worker-js harness", () => {
  for (const [name, code] of SAMPLES) {
    it(`exec: ${name}`, async () => {
      const [js, fw] = await Promise.all([
        runWorker({ mode: "exec", code }),
        runFw({ mode: "exec", code }),
      ]);
      expect(fw.logs).toEqual(js.logs);
      expect(fw.ok).toBe(js.ok);
      expect(fw.error).toEqual(js.error);
    });
  }

  it("assertion rows carry the same expected, actual and label", async () => {
    const code = "const got = { a: 1 }; const n = 2;";
    const tests = [
      { name: "equal passes", code: "assertEqual(n, 2);" },
      { name: "equal fails", code: "assertEqual(n, 3, 'the count');" },
      { name: "deep passes", code: "assertDeepEqual(got, { a: 1 });" },
      { name: "deep fails", code: "assertDeepEqual(got, { a: 2 });" },
      { name: "throwing fails", code: "missing();" },
      {
        name: "logs are captured per row",
        code: "console.log('inside', n); assertEqual(n, 2);",
      },
    ];
    const [js, fw] = await Promise.all([
      runWorker({ mode: "tests", code, tests }),
      runFw({ mode: "tests", code, tests }),
    ]);
    expect(fw.results).toEqual(js.results);
  });

  it("deep equality tells built-ins apart and survives cycles, the same in both", async () => {
    // A Date, a Set, a Map and {} all have no own keys, so comparing keys
    // alone called every one of them equal to every other
    const cases: Array<[string, string, boolean]> = [
      ["equal dates", "assertDeepEqual(new Date(0), new Date(0));", true],
      ["different dates", "assertDeepEqual(new Date(0), new Date(1));", false],
      ["different regexps", "assertDeepEqual(/a/g, /a/i);", false],
      [
        "sets by content, in any order",
        "assertDeepEqual(new Set([1, 2]), new Set([2, 1]));",
        true,
      ],
      ["different sets", "assertDeepEqual(new Set([1]), new Set([2]));", false],
      [
        "maps by entry",
        "assertDeepEqual(new Map([['a', { x: 1 }]]), new Map([['a', { x: 1 }]]));",
        true,
      ],
      [
        "different maps",
        "assertDeepEqual(new Map([['a', 1]]), new Map([['a', 2]]));",
        false,
      ],
      ["a set is not an empty object", "assertDeepEqual(new Set([1]), {});", false],
      [
        "equal cycles",
        "const a = { n: 1 }; a.me = a; const b = { n: 1 }; b.me = b; assertDeepEqual(a, b);",
        true,
      ],
      [
        "unequal cycles",
        "const a = { n: 1 }; a.me = a; const b = { n: 2 }; b.me = b; assertDeepEqual(a, b);",
        false,
      ],
    ];
    const tests = cases.map(([name, code]) => ({ name, code }));
    const [js, fw] = await Promise.all([
      runWorker({ mode: "tests", code: "", tests }),
      runFw({ mode: "tests", code: "", tests }),
    ]);
    const want = cases.map(([name, , pass]) => ({ name, pass }));
    expect(js.results!.map(({ name, pass }) => ({ name, pass }))).toEqual(want);
    expect(fw.results).toEqual(js.results);
  });

  it("caps output at the same line count and line length", async () => {
    const code = `for (let i = 0; i < ${MAX_LOGS + 10}; i++) console.log('x');\nconsole.log('y'.repeat(${MAX_LOG_CHARS + 100}));`;
    const [js, fw] = await Promise.all([
      runWorker({ mode: "exec", code }),
      runFw({ mode: "exec", code }),
    ]);
    expect(fw.logs).toHaveLength(MAX_LOGS + 1);
    expect(fw.logs).toEqual(js.logs);
    expect(fw.logs!.at(-1)).toBe(`... output truncated at ${MAX_LOGS} lines`);
  });

  it("awaits async submissions and settles pending timers before reporting", async () => {
    const code =
      "await new Promise((r) => setTimeout(r, 1));\nsetTimeout(() => console.log('late'), 0);\nconsole.log('first');";
    const [js, fw] = await Promise.all([
      runWorker({ mode: "exec", code }),
      runFw({ mode: "exec", code }),
    ]);
    expect(fw.logs).toEqual(["first", "late"]);
    expect(fw.logs).toEqual(js.logs);
  });
});
