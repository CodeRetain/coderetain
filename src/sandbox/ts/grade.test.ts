import { describe, it, expect } from "vitest";
import { gradeTs } from "./grade";

// The compiler-host grading logic, exercised directly with the real TypeScript
// compiler — no Worker involved, per the thin-wrapper rule: ts-worker.ts only
// forwards messages to this module.

describe("gradeTs — diagnostics", () => {
  it("clean code type-checks: no diagnostics, emitted JS ready", () => {
    const r = gradeTs("const n: number = 1;\nconsole.log(n);", undefined);
    expect(r.fatal).toBeUndefined();
    expect(r.diagnostics).toEqual([]);
    expect(r.typesOk).toBe(true);
    expect(r.emitted).toContain("console.log(n)");
    expect(r.emitted).not.toContain(": number");
  });

  it("a type error is surfaced editor-style: file, line, col, code, message", () => {
    const r = gradeTs("const n: number = 'hi';", undefined, "narrow.ts");
    expect(r.typesOk).toBe(false);
    expect(r.diagnostics).toHaveLength(1);
    const d = r.diagnostics[0];
    expect(d.code).toBe(2322);
    expect(d.line).toBe(1);
    expect(d.col).toBe(7);
    expect(d.formatted).toBe(
      "narrow.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    );
  });

  it("strict is the default: an implicit any is an error", () => {
    const r = gradeTs("function f(x) { return x; }", undefined);
    expect(r.diagnostics.map((d) => d.code)).toContain(7006);
  });

  it("strict can be relaxed per item spec", () => {
    const r = gradeTs("function f(x) { return x; }\nconsole.log(f(1));", {
      strict: false,
    });
    expect(r.typesOk).toBe(true);
  });

  it("lib follows the spec: es2016 array methods vanish under an es5 target", () => {
    const code = "const has = [1, 2].includes(2);\nconsole.log(has);";
    expect(gradeTs(code, { target: "es5" }).diagnostics.map((d) => d.code)).toContain(
      2550,
    );
    expect(gradeTs(code, undefined).typesOk).toBe(true);
  });

  it("console exists in the type environment, because the sandbox injects it", () => {
    const r = gradeTs("console.log('hello', 1, true);", undefined);
    expect(r.typesOk).toBe(true);
  });

  it("the DOM does not exist in the type environment, because the sandbox has none", () => {
    const r = gradeTs("document.title = 'x';", undefined);
    expect(r.diagnostics.map((d) => d.code)).toContain(2584);
  });
});

describe("gradeTs — diagnostic expectations", () => {
  const bad = "const n: number = 'hi';";
  const NOT_NUMBER = "Type 'string' is not assignable to type 'number'";

  it("the right code with a different message is somebody else's error", () => {
    const r = gradeTs("const s: string = 1;", {
      checks: [{ kind: "diagnostic", code: 2322, message: NOT_NUMBER }],
    });
    expect(r.diagnostics.map((d) => d.code)).toEqual([2322]);
    expect(r.checks[0].pass).toBe(false);
  });

  it("the expected error does not excuse an unrelated one beside it", () => {
    const r = gradeTs(bad + "\nmissing();", {
      checks: [{ kind: "diagnostic", code: 2322, message: NOT_NUMBER }],
    });
    expect(r.checks[0].pass).toBe(false);
    expect(r.checks[0].error).toContain("expected only error TS2322");
  });

  it("present: the expected code passes the check, and execution stays gated", () => {
    const r = gradeTs(bad, {
      checks: [{ kind: "diagnostic", code: 2322, message: NOT_NUMBER }],
    });
    expect(r.checks).toHaveLength(1);
    expect(r.checks[0]).toMatchObject({
      name: "type-check: expects error TS2322",
      pass: true,
    });
    expect(r.typesOk).toBe(false); // an expected error is still an error to run
  });

  it("absent: expecting a code on clean code fails and says the code was clean", () => {
    const r = gradeTs("const n = 1;\nconsole.log(n);", {
      checks: [{ kind: "diagnostic", code: 2322, message: NOT_NUMBER }],
    });
    expect(r.checks[0].pass).toBe(false);
    expect(r.checks[0].error).toContain("TS2322");
    expect(r.checks[0].error).toContain("clean");
  });

  it("wrong code: a different error does not satisfy the expectation, and is shown", () => {
    const r = gradeTs(bad, {
      checks: [{ kind: "diagnostic", code: 2345, message: NOT_NUMBER }],
    });
    expect(r.checks[0].pass).toBe(false);
    expect(r.checks[0].error).toContain("expected error TS2345");
    expect(r.checks[0].error).toContain("TS2322"); // what it actually got
  });

  it("no-errors is the default check, and failure carries every diagnostic formatted", () => {
    const r = gradeTs(bad + "\nconst m: string = 3;", undefined);
    expect(r.checks).toHaveLength(1);
    expect(r.checks[0].name).toBe("type-check: no errors");
    expect(r.checks[0].pass).toBe(false);
    const lines = r.checks[0].error!.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("TS2322");
    expect(lines[1]).toContain("TS2322");
  });
});

describe("gradeTs — inferred-type assertions", () => {
  it("asserts the checker's inferred type of a variable", () => {
    const r = gradeTs("let n = 1;\nconsole.log(n);", {
      checks: [{ kind: "inferred-type", decl: "n", expected: "number" }],
    });
    expect(r.checks[0]).toMatchObject({ name: "inferred type of n", pass: true });
  });

  it("functions print as call signatures via the checker's type-to-string", () => {
    const code =
      "function pick(a: string, b: number) {\n  return b > 0 ? a : null;\n}\nconsole.log(pick('x', 1));";
    const r = gradeTs(code, {
      checks: [
        {
          kind: "inferred-type",
          decl: "pick",
          expected: "(a: string, b: number) => string | null",
        },
      ],
    });
    expect(r.checks[0].pass).toBe(true);
  });

  it("a mismatch reports expected vs actual, whitespace-insensitively", () => {
    const r = gradeTs("let n = 'hi';\nconsole.log(n);", {
      checks: [{ kind: "inferred-type", decl: "n", expected: "number" }],
    });
    expect(r.checks[0].pass).toBe(false);
    expect(r.checks[0].expected).toBe("number");
    expect(r.checks[0].actual).toBe("string");
  });

  it("a missing declaration fails with a message, not a crash", () => {
    const r = gradeTs("const other = 1;\nconsole.log(other);", {
      checks: [{ kind: "inferred-type", decl: "missing", expected: "number" }],
    });
    expect(r.checks[0].pass).toBe(false);
    expect(r.checks[0].error).toContain("missing");
  });
});

describe("gradeTs — emitted-JS characteristics", () => {
  const code = "const f = () => 1;\nconsole.log(f());";

  it("target shapes the emit: es5 downlevels arrows", () => {
    const es5 = gradeTs(code, {
      target: "es5",
      checks: [{ kind: "emit", includes: ["function"], excludes: ["=>"] }],
    });
    expect(es5.checks[0].pass).toBe(true);
    expect(es5.typesOk).toBe(true);
  });

  it("es2020 keeps them, and a failed expectation names the substring", () => {
    const r = gradeTs(code, {
      checks: [{ kind: "emit", includes: ["=>"], excludes: ["var f"] }],
    });
    expect(r.checks[0].pass).toBe(true);
    const miss = gradeTs(code, { checks: [{ kind: "emit", includes: ["function f"] }] });
    expect(miss.checks[0].pass).toBe(false);
    expect(miss.checks[0].error).toContain('"function f"');
  });
});
