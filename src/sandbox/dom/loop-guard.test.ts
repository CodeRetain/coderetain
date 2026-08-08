import { describe, it, expect } from "vitest";
import { LOOP_GUARD_MESSAGE, transpileTsx } from "../ts/grade";

// The loop-guard transform is the dom runtime's sync-loop guarantee — the
// harness iframe shares the main thread, so nothing can preempt a while(true)
// there. These tests prove the guarantee where it is made: the transpile path
// runs in-process, the guarded code executes against a controlled deadline,
// and a loop that would have spun forever throws the documented RangeError.

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...values: unknown[]) => Promise<unknown>;

function guardedJs(source: string): string {
  const reply = transpileTsx(source, "main.js", true);
  expect(reply.fatal).toBeUndefined();
  expect(reply.diagnostics).toEqual([]);
  expect(reply.code).not.toBeNull();
  return reply.code as string;
}

/** Run guarded code with the deadline already in the past, so the first check
 * that executes is the one that fires. */
function runExpired(code: string): Promise<unknown> {
  const fn = new AsyncFunction("__crDeadline", '"use strict";\n' + code);
  return fn(Date.now() - 1);
}

describe("loop-guard transform", () => {
  it("is off by default — the react transpile path is untouched", () => {
    const out = transpileTsx("while (a) { b(); }", "main.js");
    expect(out.code).not.toContain("__crDeadline");
  });

  it("terminates a while(true) at the deadline with the documented message", async () => {
    await expect(runExpired(guardedJs("while (true) {}"))).rejects.toThrow(
      LOOP_GUARD_MESSAGE,
    );
    await expect(runExpired(guardedJs("while (true) {}"))).rejects.toBeInstanceOf(
      RangeError,
    );
  });

  it("guards every loop form", () => {
    const code = guardedJs(
      [
        "for (let i = 0; ; i++) { a(); }",
        "for (const k in o) { a(); }",
        "for (const v of xs) { a(); }",
        "do { a(); } while (true);",
        "while (true) a();",
      ].join("\n"),
    );
    // one check per loop body; the single-statement while gains a block
    expect(code.match(/__crDeadline/g)?.length).toBeGreaterThanOrEqual(10);
  });

  it("guards function preambles, so a recursive spin without a loop still dies", async () => {
    await expect(
      runExpired(guardedJs("function spin() { spin(); } spin();")),
    ).rejects.toThrow(LOOP_GUARD_MESSAGE);
  });

  it("rewrites an expression-bodied arrow without changing what it returns", async () => {
    const fn = new AsyncFunction(
      "__crDeadline",
      '"use strict";\n' + guardedJs("const twice = (n) => n * 2; return twice(21);"),
    );
    await expect(fn(Date.now() + 60_000)).resolves.toBe(42);
  });

  it("changes nothing observable for code that finishes inside its budget", async () => {
    const fn = new AsyncFunction(
      "__crDeadline",
      '"use strict";\n' +
        guardedJs("let sum = 0; for (let i = 1; i <= 10; i++) { sum += i; } return sum;"),
    );
    await expect(fn(Date.now() + 60_000)).resolves.toBe(55);
  });

  it("leaves code alone when no deadline is set — snippets outside the harness run free", async () => {
    const fn = new AsyncFunction(
      "__crDeadline",
      '"use strict";\n' + guardedJs("let n = 0; while (n < 3) { n++; } return n;"),
    );
    await expect(fn(undefined)).resolves.toBe(3);
  });
});
