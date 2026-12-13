import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import type { Concept, Item, Paragraph } from "./types";
import {
  RETIRED_TERMS,
  answerLeaks,
  boilerplate,
  commentsOf,
  itemText,
  longPredicts,
  retiredTerms,
} from "../scripts/content-audit-lib";

const doc = readFileSync(
  new URL("../docs/EDITORIAL-STANDARD.md", import.meta.url),
  "utf8",
);

// The standard's retired-terms table and the audit's patterns are two copies
// of one list. Either drifting alone makes the other wrong, so this pins them.
describe("docs/EDITORIAL-STANDARD.md", () => {
  it.each(RETIRED_TERMS.map((r) => r.term))("lists the retired term %s", (term) => {
    expect(doc).toMatch(new RegExp(`^\\| ${term.replace(/[-]/g, "\\-")}\\s+\\|`, "m"));
  });

  it("pins the runtime versions the lessons are checked against", async () => {
    const lock = JSON.parse(
      readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"),
    );
    const v = (name: string) => lock.packages[`node_modules/${name}`].version as string;
    expect(doc).toContain(`| ${v("typescript")} `);
    expect(doc).toContain(`| ${v("react")} `);
    expect(doc).toContain(`| ${v("@vue/runtime-core")} `);
  });
});

const para = (...parts: [string, boolean][]): Paragraph =>
  parts.map(([s, code]) => ({ s, code, plain: !code }));
const text = (s: string) => para([s, false]);

const predict = (key: string, lines: number, paras: Paragraph[] = []): Item =>
  ({
    key,
    kind: "predict",
    kindLabel: "predict output",
    title: "t",
    fileLabel: "read-only",
    paras,
    hints: [],
    code: "",
    expected: Array.from({ length: lines }, (_, i) => String(i)),
    tests: [],
  }) as Item;

describe("content audit", () => {
  it("flags retired terms in prose and leaves ordinary words alone", () => {
    const found = retiredTerms([
      { where: "a", text: "A ref is a box; .value is the wire." },
      { where: "b", text: "Pass an updater function instead of a value." },
    ]);
    expect(found.map((f) => f.where)).toEqual(["a", "a"]);
  });

  it("flags predicts past the line limit only", () => {
    expect(
      longPredicts([predict("short", 3), predict("long", 4)]).map((f) => f.where),
    ).toEqual(["long"]);
  });

  it("flags a paragraph repeated across items", () => {
    const same = [text("Read the code and type exactly what it prints, line by line.")];
    const found = boilerplate([
      predict("a", 1, same),
      predict("b", 1, same),
      predict("c", 1, same),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].where).toBe("3 items");
  });

  it("flags a brief that quotes solution-only code, exempting only a lesson's intro", () => {
    const fix = (key: string, brief: Paragraph[]): Item =>
      ({
        key,
        kind: "fix",
        kindLabel: "fix the bug",
        title: "t",
        fileLabel: "f.js",
        paras: brief,
        hints: [],
        stub: "setCount(count + 1);",
        solution: "setCount((c) => c + 1);",
        tests: [],
      }) as Item;
    const leaky = [para(["Use ", false], ["(c) => c + 1", true], [" instead.", false])];
    const fair = [text("Two clicks in one event should both land.")];
    const concept = {
      id: "x",
      intro: fix("x.intro", leaky),
      variants: [fix("x.v1", leaky), fix("x.v2", fair)],
    } as unknown as Concept;
    expect(answerLeaks(concept).map((f) => f.where)).toEqual(["x.v1.paras"]);
    const checkpoint = { ...concept, checkpoint: true } as Concept;
    expect(answerLeaks(checkpoint).map((f) => f.where)).toEqual([
      "x.intro.paras",
      "x.v1.paras",
    ]);
  });

  it("reads code comments but not URLs or strings", () => {
    expect(
      commentsOf(
        [
          "const url = 'https://example.com'; // the endpoint",
          "/* a block",
          "   comment */",
          "const s = '//not a comment';",
        ].join("\n"),
      ),
    ).toEqual(["a block\n   comment", "the endpoint"]);
  });

  it("covers test names, compare options and code comments", () => {
    const compare = {
      key: "c.v1",
      kind: "compare",
      kindLabel: "compare",
      title: "t",
      fileLabel: "read-only",
      paras: [],
      hints: [],
      a: { label: "version A", code: "f(); // the box version" },
      b: { label: "version B", code: "g();" },
      options: [{ id: "o1", text: text("It quacks like a duck.") }],
      explain: { paras: [text("Because.")], code: null },
      tests: [],
    } as unknown as Item;
    const write = {
      key: "w.v1",
      kind: "write",
      kindLabel: "implement",
      title: "t",
      fileLabel: "f.js",
      paras: [],
      hints: [],
      stub: "// fill the box",
      solution: "x();",
      tests: [{ name: "the wire carries the value", code: "" }],
    } as unknown as Item;
    const where = itemText(compare)
      .concat(itemText(write))
      .map((t) => t.where);
    expect(where).toEqual(
      expect.arrayContaining([
        "c.v1.options.o1",
        "c.v1.explain[0]",
        "c.v1.a.comments[0]",
        "w.v1.tests[0]",
        "w.v1.stub.comments[0]",
      ]),
    );
  });
});
