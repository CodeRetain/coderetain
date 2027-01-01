import { describe, it, expect } from "vitest";
import {
  MIN_CALIBRATION_RECORDS,
  calibrationCoverage,
  calibrationSet,
  canCalibrate,
  historySet,
  miscalibratedVariants,
  variantStats,
} from "./calibration";
import type { AssistanceLevel, ReviewRecord } from "../types";

const T0 = new Date(2026, 5, 1, 12, 0, 0).getTime();

const rec = (over: Partial<ReviewRecord> = {}): ReviewRecord =>
  ({
    ts: T0,
    conceptId: "c1",
    variantId: "c1.v1",
    itemVersion: 1,
    firstAttemptResult: "pass",
    attempts: 1,
    assistanceLevel: "none" as AssistanceLevel,
    rating: null,
    elapsedMs: 60_000,
    scheduledIntervalDays: 5,
    actualDelayDays: 0,
    provenance: "verified",
    ...over,
  }) as ReviewRecord;

/** A record from before the integrity fixes: no provenance stamp. */
const preFix = (over: Partial<ReviewRecord> = {}) =>
  rec({ provenance: undefined, ...over });

describe("what calibration is allowed to read", () => {
  it("takes only records written by a build with the integrity fixes", () => {
    const log = [rec({ id: "a" }), preFix({ id: "b" }), rec({ id: "c" })];
    expect(calibrationSet(log).map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("excludes a pre-fix record even though it looks like perfect recall", () => {
    // This is the whole point. The defect wrote records claiming unassisted
    // first-attempt passes, and nothing in the content distinguishes them from
    // real ones — only the missing stamp does.
    const fabricated = preFix({
      firstAttemptResult: "pass",
      assistanceLevel: "none",
      attempts: 1,
    });
    expect(calibrationSet([fabricated])).toHaveLength(0);
  });

  it("leaves history complete — the log is not edited, only filtered on read", () => {
    const log = [rec(), preFix(), rec()];
    expect(historySet(log)).toHaveLength(3);
    expect(historySet(log)).toBe(log);
  });
});

describe("coverage", () => {
  it("reports the split and where the cut falls", () => {
    const log = [
      preFix({ ts: T0 - 3000 }),
      preFix({ ts: T0 - 1000 }),
      rec({ ts: T0, conceptId: "c1" }),
      rec({ ts: T0 + 1, conceptId: "c2" }),
    ];
    expect(calibrationCoverage(log)).toEqual({
      total: 4,
      usable: 2,
      excluded: 2,
      cutAt: T0 - 1000,
      concepts: 2,
    });
  });

  it("reports no cut when every record is stamped", () => {
    expect(calibrationCoverage([rec(), rec()]).cutAt).toBe(null);
  });

  it("handles an empty log", () => {
    expect(calibrationCoverage([])).toMatchObject({ total: 0, usable: 0, cutAt: null });
  });
});

describe("whether there is enough to fit weights on", () => {
  it("refuses below the threshold", () => {
    const log = Array.from({ length: MIN_CALIBRATION_RECORDS - 1 }, () => rec());
    expect(canCalibrate(log)).toBe(false);
  });

  it("allows at the threshold", () => {
    const log = Array.from({ length: MIN_CALIBRATION_RECORDS }, () => rec());
    expect(canCalibrate(log)).toBe(true);
  });

  it("does not count pre-fix records toward the threshold", () => {
    // A long history of contaminated records must not unlock fitting.
    const log = Array.from({ length: MIN_CALIBRATION_RECORDS * 2 }, () => preFix());
    expect(canCalibrate(log)).toBe(false);
  });
});

describe("per-variant statistics", () => {
  it("computes clean and gave-up rates per variant", () => {
    const log = [
      rec({ variantId: "v1" }),
      rec({ variantId: "v1", firstAttemptResult: "fail" }),
      rec({ variantId: "v1", assistanceLevel: "solution_revealed" }),
      rec({ variantId: "v1" }),
    ];
    const [v] = variantStats(log);
    expect(v.attempts).toBe(4);
    expect(v.cleanRate).toBe(0.5);
    expect(v.gaveUpRate).toBe(0.25);
  });

  it("leaves hinted passes out of the clean rate", () => {
    const log = [
      rec({ assistanceLevel: "conceptual_hint" }),
      rec({ assistanceLevel: "code_hint" }),
    ];
    expect(variantStats(log)[0].cleanRate).toBe(0);
  });

  it("separates item versions — a rewrite is a different instrument", () => {
    // Pooling them would hide exactly the change an author made to fix a bad
    // variant.
    const log = [
      rec({ variantId: "v1", itemVersion: 1, firstAttemptResult: "fail" }),
      rec({ variantId: "v1", itemVersion: 1, firstAttemptResult: "fail" }),
      rec({ variantId: "v1", itemVersion: 2 }),
      rec({ variantId: "v1", itemVersion: 2 }),
    ];
    const stats = variantStats(log);
    expect(stats).toHaveLength(2);
    expect(stats.find((s) => s.itemVersion === 1)!.cleanRate).toBe(0);
    expect(stats.find((s) => s.itemVersion === 2)!.cleanRate).toBe(1);
  });

  it("treats a missing itemVersion as 1", () => {
    const log = [rec({ itemVersion: undefined }), rec({ itemVersion: 1 })];
    expect(variantStats(log)).toHaveLength(1);
  });

  it("reports the median elapsed time, not the mean", () => {
    // One person who left the tab open over lunch should not define the item.
    const log = [
      rec({ elapsedMs: 30_000 }),
      rec({ elapsedMs: 40_000 }),
      rec({ elapsedMs: 50_000 }),
      rec({ elapsedMs: 9_000_000 }),
    ];
    expect(variantStats(log)[0].medianElapsedMs).toBe(45_000);
  });

  it("ignores pre-fix records", () => {
    const log = [rec({ variantId: "v1" }), preFix({ variantId: "v1" })];
    expect(variantStats(log)[0].attempts).toBe(1);
  });

  it("sorts hardest first, so the worst variant is the first thing seen", () => {
    const log = [
      rec({ variantId: "easy" }),
      rec({ variantId: "easy" }),
      rec({ variantId: "hard", firstAttemptResult: "fail" }),
      rec({ variantId: "hard", firstAttemptResult: "fail" }),
    ];
    expect(variantStats(log).map((v) => v.variantId)).toEqual(["hard", "easy"]);
  });
});

describe("flagging variants an author should look at", () => {
  const many = (n: number, over: Partial<ReviewRecord>) =>
    Array.from({ length: n }, () => rec(over));

  it("flags a variant almost nobody passes cleanly", () => {
    const log = many(10, { variantId: "brutal", firstAttemptResult: "fail" });
    expect(miscalibratedVariants(log).map((v) => v.variantId)).toEqual(["brutal"]);
  });

  it("flags a variant everybody passes — it is measuring nothing", () => {
    const log = many(10, { variantId: "free" });
    expect(miscalibratedVariants(log).map((v) => v.variantId)).toEqual(["free"]);
  });

  it("stays quiet about a well-calibrated variant", () => {
    const log = [
      ...many(6, { variantId: "ok" }),
      ...many(4, { variantId: "ok", firstAttemptResult: "fail" }),
    ];
    expect(miscalibratedVariants(log)).toHaveLength(0);
  });

  it("stays quiet until there are enough attempts to mean anything", () => {
    // Two failures out of two is not evidence of a bad item.
    const log = many(2, { variantId: "new", firstAttemptResult: "fail" });
    expect(miscalibratedVariants(log)).toHaveLength(0);
  });
});
