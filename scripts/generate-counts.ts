// Derives every published item/variant/concept count from the content
// registry and writes the two generated artifacts. Run via vite-node (it
// imports the TypeScript registry directly): npm run generate:counts.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONCEPTS, CONTENT_VERSION, TRACKS } from "../src/content/concepts";
import { HOME } from "../src/router/routes";
import { computeCounts, renderCountsMd, renderCountsTs } from "./counts-lib";
import { injectHead, renderHead } from "./head-lib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const counts = computeCounts(CONCEPTS, TRACKS, CONTENT_VERSION);

const tsPath = join(root, "src/content/counts.generated.ts");
const mdPath = join(root, "docs/counts.generated.md");
writeFileSync(tsPath, renderCountsTs(counts));
writeFileSync(mdPath, renderCountsMd(counts));

// index.html's head quotes the counts (HOME_DESCRIPTION does), so it is
// regenerated here rather than left to be noticed later. It used to be
// hand-maintained and had drifted two graded items behind itself.
const indexPath = join(root, "index.html");
writeFileSync(indexPath, injectHead(readFileSync(indexPath, "utf8"), renderHead(HOME)));

console.log(
  `counts: ${counts.concepts} concepts, ${counts.items} graded items ` +
    `(${counts.variants} variants, ${counts.predicts} predicts) → ` +
    `src/content/counts.generated.ts, docs/counts.generated.md`,
);
