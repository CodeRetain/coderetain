import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// One claim the product is not allowed to make.
//
// "A two-minute lesson" was in the hero, the meta description, the README and
// five drafted launch posts, and nothing in the app has ever measured how long
// a lesson takes. It is the easiest kind of copy to write and the hardest to
// notice, because it sounds like a description rather than a promise.
//
// So it is a test instead of a note in a doc. Duration claims come back the
// day someone needs a concrete-sounding sentence; this fails the gate when
// they do. If CodeRetain ever instruments reading time, delete the rule — do
// not weaken it to let one number through.

const root = new URL("..", import.meta.url).pathname;

/** "two-minute", "2 minute", "10-minutes". */
const SPELLED =
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)[-\s]minutes?\b/i;
/** "2 min", "≈ 2min". */
const ABBREVIATED = /\b\d+\s?mins?\b/i;

/** Everything the browser or a reader actually receives. */
const SURFACES = ["index.html", "README.md"];
const SOURCE_DIR = "src";
const SKIP = new Set(["copy.test.ts"]);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) {
      out.push(...sourceFiles(rel));
    } else if (/\.tsx?$/.test(name) && !SKIP.has(name)) {
      out.push(rel);
    }
  }
  return out;
}

describe("duration claims", () => {
  const files = [...SURFACES, ...sourceFiles(SOURCE_DIR)];

  it("scans every shipped surface, so the rule cannot be true vacuously", () => {
    expect(files).toContain("index.html");
    expect(files).toContain("README.md");
    expect(files).toContain(join("src", "components", "home", "HomeView.tsx"));
    expect(files).toContain(join("src", "router", "routes.ts"));
    expect(files.length).toBeGreaterThan(40);
  });

  it.each(["index.html", "README.md"])("%s promises no lesson length", (rel) => {
    const text = readFileSync(join(root, rel), "utf8");
    expect(SPELLED.test(text)).toBe(false);
    expect(ABBREVIATED.test(text)).toBe(false);
  });

  it("no source file promises one either", () => {
    const offenders = sourceFiles(SOURCE_DIR).filter((rel) => {
      const text = readFileSync(join(root, rel), "utf8");
      return SPELLED.test(text) || ABBREVIATED.test(text);
    });
    expect(offenders).toEqual([]);
  });
});
