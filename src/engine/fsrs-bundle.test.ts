import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// `ts-fsrs` is a devDependency and must stay one. It exists so the oracle test
// can check our arithmetic against a reference; if it ever leaks into an
// import that ships, we have paid ~20 kB to duplicate code we already wrote and
// the argument for hand-rolling collapses.
//
// package.json placement alone doesn't enforce this — a stray import in src/
// would bundle it happily and only show up in the treemap, which nobody reads
// on a normal day. So assert it directly.

const SRC = join(import.meta.dirname, "..");

function* sourceFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      yield* sourceFiles(full);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      yield full;
    }
  }
}

describe("ts-fsrs stays out of the bundle", () => {
  it("is imported by the oracle test and nothing else", () => {
    const importers: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, "utf8");
      if (/from\s+["']ts-fsrs["']|require\(\s*["']ts-fsrs["']\s*\)|import\(\s*["']ts-fsrs["']\s*\)/.test(text)) {
        importers.push(file.slice(SRC.length + 1));
      }
    }
    expect(importers).toEqual(["engine/fsrs-oracle.test.ts"]);
  });

  it("is declared as a devDependency, not a dependency", () => {
    const pkg = JSON.parse(readFileSync(join(SRC, "..", "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["ts-fsrs"]).toBeUndefined();
    expect(pkg.devDependencies?.["ts-fsrs"]).toBeDefined();
  });
});
