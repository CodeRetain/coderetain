import { describe, it, expect } from "vitest";
import { Text } from "@codemirror/state";
import { gradeTs } from "../sandbox/ts/grade";
import { toEditorDiagnostics } from "./diagnostics";
import type { CodeDiagnostic } from "../types";

// The inline-marker path, end to end but without a browser: real compiler
// diagnostics in, document offsets out. The offsets are checked by slicing the
// document with them — a marker that covers the wrong text is the failure this
// catches, and eyeballing line/col numbers would not.

const docOf = (code: string) => Text.of(code.split("\n"));
const covered = (code: string, d: { from: number; to: number }) =>
  code.slice(d.from, d.to);

const diag = (over: Partial<CodeDiagnostic> = {}): CodeDiagnostic => ({
  code: 2322,
  message: "boom",
  line: 1,
  col: 1,
  length: 1,
  formatted: "main.ts(1,1): error TS2322: boom",
  ...over,
});

describe("toEditorDiagnostics", () => {
  it("marks exactly the source text the compiler complained about", () => {
    const code = "const n: number = 'hi';\nconsole.log(n);";
    const marks = toEditorDiagnostics(docOf(code), gradeTs(code, undefined).diagnostics);
    expect(marks).toHaveLength(1);
    expect(covered(code, marks[0])).toBe("n");
    expect(marks[0].severity).toBe("error");
    expect(marks[0].source).toBe("TS2322");
    expect(marks[0].message).toContain("not assignable");
  });

  it("finds the offending token on a later line, not just the first", () => {
    const code = "const a = 1;\nconst b = 2;\nconst wrong: string = a + b;";
    const marks = toEditorDiagnostics(docOf(code), gradeTs(code, undefined).diagnostics);
    expect(covered(code, marks[0])).toBe("wrong");
  });

  it("keeps every diagnostic when one line has several", () => {
    const code = "const a: number = 'x';\nconst b: number = 'y';";
    const marks = toEditorDiagnostics(docOf(code), gradeTs(code, undefined).diagnostics);
    expect(marks.map((m) => covered(code, m))).toEqual(["a", "b"]);
  });

  it("drops diagnostics the compiler could not place", () => {
    expect(
      toEditorDiagnostics(docOf("const a = 1;"), [diag({ line: 0, col: 0 })]),
    ).toEqual([]);
  });

  it("always covers at least one character, so a zero-length span still shows", () => {
    const marks = toEditorDiagnostics(docOf("const a = 1;"), [diag({ length: 0 })]);
    expect(marks[0].to).toBe(marks[0].from + 1);
  });

  it("clamps positions past the end of the document instead of throwing", () => {
    const code = "const a = 1;";
    const marks = toEditorDiagnostics(docOf(code), [
      diag({ line: 99, col: 99, length: 500 }),
    ]);
    expect(marks[0].from).toBeLessThanOrEqual(code.length);
    expect(marks[0].to).toBe(code.length);
  });

  it("returns nothing for code that compiles clean", () => {
    const code = "const n: number = 1;\nconsole.log(n);";
    expect(
      toEditorDiagnostics(docOf(code), gradeTs(code, undefined).diagnostics),
    ).toEqual([]);
  });
});
