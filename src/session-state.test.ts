import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// docs/SESSION-STATE.md is the cheap first read for a session starting work.
// It only earns its tokens while two things stay true: the authority it names
// is the real one, and the file stays an index rather than becoming another
// plan. Both have failed silently before — the retired plan carried NEXT
// markers for merged work, and this repo's rule is already "one authoritative
// plan at a time" — so both are asserted here instead of trusted.

const docsDir = new URL("../docs/", import.meta.url).pathname;
const state = readFileSync(join(docsDir, "SESSION-STATE.md"), "utf8");

/** A real status line, not a quoted-for-the-record mention in prose. */
const AUTHORITATIVE = /^\*\*Status:\*\* AUTHORITATIVE/m;

const topLevelDocs = readdirSync(docsDir).filter(
  (name) => name.endsWith(".md") && statSync(join(docsDir, name)).isFile(),
);

describe("docs/SESSION-STATE.md", () => {
  const named = /Plan: `docs\/([a-z0-9-]+\.md)`/.exec(state)?.[1];

  it("names its authority", () => {
    expect(named).toBeDefined();
  });

  it("names the one doc that actually claims authority", () => {
    const claiming = topLevelDocs.filter((name) =>
      AUTHORITATIVE.test(readFileSync(join(docsDir, name), "utf8")),
    );
    expect(claiming).toEqual([named]);
  });

  it("carries a verification point for its ground truth", () => {
    expect(state).toMatch(/main @ [0-9a-f]{7}/);
  });

  it("stays an index — small enough to be the cheap first read", () => {
    expect(state.split("\n").length).toBeLessThanOrEqual(60);
    expect(state.length).toBeLessThanOrEqual(5000);
  });
});
