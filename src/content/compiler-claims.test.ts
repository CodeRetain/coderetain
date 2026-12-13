import { describe, it, expect } from "vitest";
import { CONCEPTS } from "./concepts";
import { gradeTs } from "../sandbox/ts/grade";
import type { TsCheck } from "../types";

// A display-only `code` block in a typescript-runtime lesson, or the code in a
// callout, is not type-checked by the selftest, so a claim it makes about the
// compiler — this line is an error, that helper's inferred type is a predicate
// — would otherwise rest on whatever the author saw in a scratch project once.
// docs/EDITORIAL-STANDARD.md §3 rule 6 makes those claims annotations, and this
// file holds every block to them against the compiler the runtime ships, with
// the runtime's own options:
//
//   // error TS2339               this line produces TS2339
//   // error TS2339: Property 'x'  …and its message starts with that text
//   // type: (x: unknown) => x is string
//                                  the const, let, var or function declared
//                                  on this line has that type
//
// An annotation alone on its line applies to the code line above it. Every
// diagnostic the block produces must be annotated, so a block with no
// annotations is a claim that it type-checks clean.

interface Claim {
  line: number;
  kind: "error" | "type";
  code?: number;
  text?: string;
  decl?: string;
}

const ERROR = /\/\/\s*error TS(\d+)(?::\s*(.*))?$/;
const TYPE = /\/\/\s*type:\s*(.+)$/;
const DECL = /^\s*(?:export\s+)?(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/;

export function claimsOf(code: string): Claim[] {
  const lines = code.split("\n");
  const claims: Claim[] = [];
  let lastCode = 0;
  lines.forEach((raw, i) => {
    const n = i + 1;
    const standalone = /^\s*\/\//.test(raw);
    const target = standalone ? lastCode : n;
    const err = ERROR.exec(raw);
    if (err)
      claims.push({
        line: target,
        kind: "error",
        code: Number(err[1]),
        text: err[2]?.trim(),
      });
    const ty = TYPE.exec(raw);
    if (ty) {
      const decl = DECL.exec(lines[target - 1] ?? "")?.[1];
      claims.push({ line: target, kind: "type", text: ty[1].trim(), decl });
    }
    if (!standalone && raw.trim()) lastCode = n;
  });
  return claims;
}

const blocks = CONCEPTS.filter((c) => c.meta.runtime === "typescript").flatMap((c) =>
  c.lessonBody.flatMap((b, i) =>
    b.kind === "code" || (b.kind === "callout" && b.code)
      ? [{ where: `${c.id}.lesson[${i}]`, code: b.code! }]
      : [],
  ),
);

describe("compiler claims in typescript lessons", () => {
  it("finds the blocks it checks", () => {
    expect(blocks.length).toBeGreaterThan(0);
  });

  it.each(blocks)("$where matches the shipped compiler", ({ code }) => {
    const claims = claimsOf(code);
    const typeChecks: TsCheck[] = claims
      .filter((c) => c.kind === "type")
      .map((c) => {
        expect(
          c.decl,
          `a type: annotation on line ${c.line} has no declaration to check`,
        ).toBeDefined();
        return { kind: "inferred-type", decl: c.decl!, expected: c.text! };
      });
    const reply = gradeTs(code, {
      checks: typeChecks.length ? typeChecks : [{ kind: "no-errors" }],
    });
    expect(reply.fatal).toBeUndefined();

    const errors = claims.filter((c) => c.kind === "error");
    const got = reply.diagnostics.map((d) => `${d.line}: TS${d.code} ${d.message}`);
    const want = errors.map((e) => `${e.line}: TS${e.code}`);
    expect(
      reply.diagnostics.map((d) => `${d.line}: TS${d.code}`).sort(),
      `diagnostics:\n${got.join("\n")}`,
    ).toEqual(want.sort());
    for (const e of errors.filter((x) => x.text)) {
      const d = reply.diagnostics.find((x) => x.line === e.line && x.code === e.code)!;
      expect(
        d.message.replace(/\s+/g, " ").startsWith(e.text!.replace(/\s+/g, " ")),
      ).toBe(true);
    }
    if (typeChecks.length)
      for (const r of reply.checks) expect(r, r.name).toMatchObject({ pass: true });
  });
});

describe("claimsOf", () => {
  it("reads inline and standalone annotations", () => {
    const claims = claimsOf(
      [
        "const isText = (x: unknown) => typeof x === 'string'; // type: (x: unknown) => x is string",
        "f(1);",
        "// error TS2345: Argument of type",
      ].join("\n"),
    );
    expect(claims).toEqual([
      { line: 1, kind: "type", text: "(x: unknown) => x is string", decl: "isText" },
      { line: 2, kind: "error", code: 2345, text: "Argument of type" },
    ]);
  });

  it("names the function a type annotation sits on", () => {
    const claims = claimsOf(
      [
        "function isText(x: unknown) { // type: (x: unknown) => boolean",
        "  return true;",
        "}",
      ].join("\n"),
    );
    expect(claims).toEqual([
      { line: 1, kind: "type", text: "(x: unknown) => boolean", decl: "isText" },
    ]);
  });
});
