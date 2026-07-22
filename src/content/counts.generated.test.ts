import { describe, it, expect } from "vitest";
import { CONCEPTS, CONTENT_VERSION, TRACKS } from "./concepts";
import { CONTENT_COUNTS } from "./counts.generated";
import { computeCounts, renderCountsMd, renderCountsTs } from "../../scripts/counts-lib";
import generatedTs from "./counts.generated.ts?raw";
import countsMd from "../../docs/counts.generated.md?raw";
import readme from "../../README.md?raw";
import indexHtml from "../../index.html?raw";
import sandboxDoc from "../../docs/SANDBOX.md?raw";

// Regeneration guard: every published count is derived from the registry, so
// content edits that change the numbers fail here until `npm run
// generate:counts` is re-run (prebuild runs it too). The docs assertions keep
// the few places that must state numbers as prose from quietly rotting the
// way the launch copy's "69 items" did.

describe("generated counts stay true to the registry", () => {
  const live = computeCounts(CONCEPTS, TRACKS, CONTENT_VERSION);

  it("src/content/counts.generated.ts is byte-for-byte what the generator renders", () => {
    expect(generatedTs).toBe(renderCountsTs(live));
  });

  it("the imported consts deep-equal the live registry", () => {
    expect(CONTENT_COUNTS).toEqual(live);
  });

  it("docs/counts.generated.md is byte-for-byte what the generator renders", () => {
    expect(countsMd).toBe(renderCountsMd(live));
  });

  it("README, index.html, and SANDBOX.md state the real totals", () => {
    const items = `${live.items} graded items`;
    expect(readme).toContain(items);
    expect(readme).toContain(`${live.concepts} concepts`);
    expect(indexHtml).toContain(items);
    expect(sandboxDoc).toContain(items);
  });
});
