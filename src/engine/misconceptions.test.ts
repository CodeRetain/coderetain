import { describe, it, expect } from "vitest";
import {
  matchMisconception,
  misconceptionCount,
  misconceptionIndex,
  recurringMisconceptions,
} from "./misconceptions";
import type { Item, Misconception, ReviewRecord } from "../types";

// The rule these are really about is not overdiagnosing. A wrong answer usually
// means "not sure", and telling someone they hold a specific misconception they
// do not is worse than saying nothing at all — so the interesting cases here are
// the ones that must NOT match, and the ones that match without confidence.

const belief = (over: Partial<Misconception> = {}): Misconception => ({
  id: "js.a-belief",
  match: { kind: "failing", tests: ["one"] },
  note: "a thing people think",
  fix: "why that is not how it works, in a sentence",
  ...over,
});

/** Minimal item shells — the matcher reads `misconceptions` and nothing else. */
const editor = (ms: Misconception[]) => ({ kind: "fix", misconceptions: ms }) as Item;
const rows = (pass: Record<string, boolean>) =>
  Object.entries(pass).map(([name, p]) => ({ name, pass: p }));

describe("failing-test evidence", () => {
  it("matches, and is decisive when the named tests are the only failures", () => {
    const it0 = editor([belief({ match: { kind: "failing", tests: ["one", "two"] } })]);
    const hit = matchMisconception(it0, {
      results: rows({ one: false, two: false, three: true }),
    });
    expect(hit?.id).toBe("js.a-belief");
    expect(hit?.confident).toBe(true);
  });

  it("hedges when the suite is red beyond what the belief explains", () => {
    // a stub that fails everything says "did not get there", not "believes this"
    const it0 = editor([belief({ match: { kind: "failing", tests: ["one"] } })]);
    const hit = matchMisconception(it0, {
      results: rows({ one: false, two: false, three: false }),
    });
    expect(hit?.confident).toBe(false);
  });

  it("does not match when any named test passed", () => {
    const it0 = editor([belief({ match: { kind: "failing", tests: ["one", "two"] } })]);
    expect(
      matchMisconception(it0, { results: rows({ one: false, two: true }) }),
    ).toBeNull();
  });

  it("does not match an all-green suite, or no run at all", () => {
    const it0 = editor([belief()]);
    expect(matchMisconception(it0, { results: rows({ one: true }) })).toBeNull();
    expect(matchMisconception(it0, { results: null })).toBeNull();
    expect(matchMisconception(it0, {})).toBeNull();
  });
});

describe("predicted-output evidence", () => {
  const it0 = editor([
    belief({ id: "js.wrong-order", match: { kind: "output", lines: ["b", "a"] } }),
  ]);

  it("matches the exact wrong output, in order", () => {
    expect(matchMisconception(it0, { predicted: ["b", "a"] })?.confident).toBe(true);
  });

  it("does not match a different wrong answer, or a prefix of the claim", () => {
    expect(matchMisconception(it0, { predicted: ["a", "b"] })).toBeNull();
    expect(matchMisconception(it0, { predicted: ["b"] })).toBeNull();
    expect(matchMisconception(it0, { predicted: ["b", "a", "c"] })).toBeNull();
    expect(matchMisconception(it0, { predicted: [] })).toBeNull();
  });
});

describe("selected-claim evidence", () => {
  const it0 = editor([
    belief({ id: "js.picked-a", match: { kind: "option", optionId: "a" } }),
  ]);

  it("matches the option and nothing else", () => {
    expect(matchMisconception(it0, { optionId: "a" })?.confident).toBe(true);
    expect(matchMisconception(it0, { optionId: "b" })).toBeNull();
    expect(matchMisconception(it0, { optionId: null })).toBeNull();
  });
});

describe("two explanations for one answer", () => {
  it("takes the first and hedges, because that ambiguity is the point of hedging", () => {
    const it0 = editor([
      belief({ id: "js.first", match: { kind: "failing", tests: ["one"] } }),
      belief({ id: "js.second", match: { kind: "failing", tests: ["two"] } }),
    ]);
    const hit = matchMisconception(it0, { results: rows({ one: false, two: false }) });
    expect(hit?.id).toBe("js.first");
    // each claim on its own would have been decisive here; together they are not
    expect(hit?.confident).toBe(false);
  });
});

describe("recurrence, counted from the log", () => {
  const rec = (misconception: string | undefined, ts: number): ReviewRecord => ({
    ts,
    conceptId: "closures",
    variantId: "closures.v1",
    firstAttemptResult: "fail",
    attempts: 1,
    assistanceLevel: "none",
    rating: null,
    elapsedMs: 1,
    scheduledIntervalDays: 1,
    actualDelayDays: null,
    ...(misconception ? { misconception } : {}),
  });

  const log = [rec("a", 1), rec(undefined, 2), rec("a", 3), rec("b", 4), rec("a", 5)];

  it("counts one belief across the whole history", () => {
    expect(misconceptionCount(log, "a")).toBe(3);
    expect(misconceptionCount(log, "b")).toBe(1);
    expect(misconceptionCount(log, "never")).toBe(0);
  });

  it("reports only what came back, commonest first, with when", () => {
    expect(recurringMisconceptions(log)).toEqual([{ id: "a", count: 3, lastAt: 5 }]);
    expect(recurringMisconceptions([rec("a", 1)])).toEqual([]);
  });
});

describe("the index", () => {
  it("gathers every item that catches a belief, so practice has somewhere to go", () => {
    const one = { ...editor([belief({ id: "js.x" })]), key: "k1" } as Item;
    const two = {
      ...editor([belief({ id: "js.x" }), belief({ id: "js.y" })]),
      key: "k2",
    } as Item;
    const index = misconceptionIndex([one, two]);
    expect(index.get("js.x")?.itemKeys).toEqual(["k1", "k2"]);
    expect(index.get("js.y")?.itemKeys).toEqual(["k2"]);
    expect(index.get("js.z")).toBeUndefined();
  });
});
