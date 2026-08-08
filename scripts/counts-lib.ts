import type { Concept, Item, TrackId } from "../src/types";
import type { TrackMeta } from "../src/content/concepts";

// Pure derivation of every count the copy states, from the content registry.
// scripts/generate-counts.ts renders these into src/content/counts.generated.ts
// and docs/counts.generated.md; src/content/counts.generated.test.ts recomputes
// them and fails when either artifact is stale. Nothing else in the repo is
// allowed to hand-write an item count.

/** The pedagogical taxonomy the item mix is balanced over. Mechanical kinds
 * fold into five buckets: fix and debug are both bug-hunting, write and cloze
 * are both producing code, and every item of a checkpoint concept counts as
 * cumulative whatever its mechanics — the point of a checkpoint item is which
 * concepts it spans, not which pane it opens. Section checkpoints count the
 * same way, for the same reason and at a smaller scale. */
export type MixBucket = "predict" | "fix" | "implement" | "compare" | "cumulative";

export const MIX_BUCKETS: MixBucket[] = [
  "predict",
  "fix",
  "implement",
  "compare",
  "cumulative",
];

/** The four buckets a lesson item can land in. Cumulative is not one of them:
 * a checkpoint item's bucket says nothing about how the track practises. */
export type InstructionalBucket = Exclude<MixBucket, "cumulative">;

export const INSTRUCTIONAL_BUCKETS: InstructionalBucket[] = [
  "predict",
  "fix",
  "implement",
  "compare",
];

/**
 * How a track practises, as a share of its INSTRUCTIONAL items. Enforced per
 * track, with tolerance bands, by src/content/meta.test.ts.
 *
 * This used to be five shares of every item, cumulative included, and that
 * coupling was wrong in a way only the first section checkpoint could expose:
 * adding assessment mechanically diluted all four practice shares, so a track
 * that grew a second checkpoint tier failed bands describing something the
 * change had not touched. Two claims, two denominators. The practice mix is
 * measured over what a track teaches with; how much of a track is assessment
 * is CUMULATIVE_FLOOR plus the per-checkpoint item bands in meta.test.ts.
 *
 * The numbers are where the four tracks actually sit once the checkpoints are
 * taken out, not where anyone aimed: predict 28.6–30.0, fix 26.7–32.3,
 * implement 22.6–26.7, compare 16.1–17.9.
 */
export const INSTRUCTIONAL_MIX: Record<InstructionalBucket, number> = {
  predict: 0.29,
  fix: 0.29,
  implement: 0.25,
  compare: 0.17,
};

/** Every track has to be meaningfully cumulative, as a share of all its items.
 * There is deliberately no ceiling here — a track with a checkpoint per section
 * is the direction of travel, and assessment volume is bounded structurally
 * instead: at most one checkpoint per section, and item counts per checkpoint. */
export const CUMULATIVE_FLOOR = 0.14;

export const mixBucket = (c: Concept, it: Item): MixBucket => {
  if (c.checkpoint || c.sectionCheckpoint) return "cumulative";
  if (it.kind === "predict") return "predict";
  if (it.kind === "compare") return "compare";
  if (it.kind === "fix" || it.kind === "debug") return "fix";
  return "implement";
};

export type MixCounts = Record<MixBucket, number>;

export interface TrackCounts {
  id: TrackId;
  label: string;
  concepts: number;
  /** graded items: the intro challenge plus every review variant */
  items: number;
  /** review variants only (items minus intros) */
  variants: number;
  /** predict-the-output items, intros included */
  predicts: number;
  /** the item mix over MIX_BUCKETS, intros included */
  mix: MixCounts;
}

export interface ContentCounts {
  contentVersion: number;
  concepts: number;
  tracks: number;
  items: number;
  variants: number;
  predicts: number;
  /** fewest / most review variants on any one concept */
  variantsPerConcept: { min: number; max: number };
  perTrack: TrackCounts[];
}

export function computeCounts(
  concepts: Concept[],
  tracks: TrackMeta[],
  contentVersion: number,
): ContentCounts {
  const perTrack: TrackCounts[] = tracks.map((t) => {
    const list = concepts.filter((c) => c.track === t.id);
    const items = list.flatMap((c) => [c.intro, ...c.variants].map((it) => ({ c, it })));
    const mix: MixCounts = {
      predict: 0,
      fix: 0,
      implement: 0,
      compare: 0,
      cumulative: 0,
    };
    for (const { c, it } of items) mix[mixBucket(c, it)] += 1;
    return {
      id: t.id,
      label: t.label,
      concepts: list.length,
      items: items.length,
      variants: items.length - list.length,
      predicts: items.filter(({ it }) => it.kind === "predict").length,
      mix,
    };
  });
  const sum = (f: (t: TrackCounts) => number) => perTrack.reduce((n, t) => n + f(t), 0);
  const variantCounts = concepts.map((c) => c.variants.length);
  return {
    contentVersion,
    concepts: sum((t) => t.concepts),
    tracks: perTrack.length,
    items: sum((t) => t.items),
    variants: sum((t) => t.variants),
    predicts: sum((t) => t.predicts),
    variantsPerConcept: {
      min: Math.min(...variantCounts),
      max: Math.max(...variantCounts),
    },
    perTrack,
  };
}

const HEADER = "GENERATED by scripts/generate-counts.ts — do not edit by hand.";
const REGEN =
  "Regenerate with `npm run generate:counts` (runs automatically before `npm run build`).";

export function renderCountsTs(c: ContentCounts): string {
  return [
    `// ${HEADER}`,
    `// ${REGEN}`,
    "// The guard in src/content/counts.generated.test.ts fails when this file is",
    "// stale against the content registry.",
    "",
    `export const CONTENT_COUNTS = ${JSON.stringify(c, null, 2)} as const;`,
    "",
  ].join("\n");
}

export function renderCountsMd(c: ContentCounts): string {
  const row = (t: TrackCounts) =>
    `| ${t.label} | ${t.concepts} | ${t.items} | ${t.variants} | ${t.predicts} |`;
  const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(1)}%`;
  const mixRow = (t: TrackCounts) =>
    `| ${t.label} | ${MIX_BUCKETS.map((b) => `${t.mix[b]} (${pct(t.mix[b], t.items)})`).join(" | ")} |`;
  return [
    `<!-- ${HEADER} ${REGEN} -->`,
    "",
    "| Track | Concepts | Graded items | Review variants | Predict items |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...c.perTrack.map(row),
    `| **Total** | **${c.concepts}** | **${c.items}** | **${c.variants}** | **${c.predicts}** |`,
    "",
    `Each concept is a lesson, one intro challenge, and ${c.variantsPerConcept.min}–${c.variantsPerConcept.max} review variants. Content version ${c.contentVersion}.`,
    "",
    "## Item mix",
    "",
    `Target ${INSTRUCTIONAL_BUCKETS.map((b) => `${Math.round(INSTRUCTIONAL_MIX[b] * 100)}% ${b}`).join(" / ")}`,
    "of a track's instructional items, plus at least",
    `${Math.round(CUMULATIVE_FLOOR * 100)}% of all its items cumulative — held per track inside`,
    "the tolerance bands src/content/meta.test.ts enforces. The percentages in the",
    "table below are of all items, cumulative included, which is why they read",
    "lower than the targets on a track carrying section checkpoints.",
    "",
    `| Track | ${MIX_BUCKETS.join(" | ")} |`,
    `| --- | ${MIX_BUCKETS.map(() => "---:").join(" | ")} |`,
    ...c.perTrack.map(mixRow),
    "",
  ].join("\n");
}
