// Derives every published item/variant/concept count from the content
// registry and writes the two generated artifacts. Run via vite-node (it
// imports the TypeScript registry directly): npm run generate:counts.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONCEPTS, CONTENT_VERSION, TRACKS } from "../src/content/concepts";
import { computeCounts, renderCountsMd, renderCountsTs } from "./counts-lib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const counts = computeCounts(CONCEPTS, TRACKS, CONTENT_VERSION);

const tsPath = join(root, "src/content/counts.generated.ts");
const mdPath = join(root, "docs/counts.generated.md");
writeFileSync(tsPath, renderCountsTs(counts));
writeFileSync(mdPath, renderCountsMd(counts));

console.log(
  `counts: ${counts.concepts} concepts, ${counts.items} graded items ` +
    `(${counts.variants} variants, ${counts.predicts} predicts) → ` +
    `src/content/counts.generated.ts, docs/counts.generated.md`,
);
