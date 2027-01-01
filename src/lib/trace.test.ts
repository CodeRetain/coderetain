import { describe, expect, it } from "vitest";
import type { QueueCall, TraceStep } from "../types";
import {
  laneStates,
  laneText,
  lastReplacement,
  queueCode,
  traceLogs,
  walkQueue,
} from "./trace";

const step = { phase: 0, note: "" };
const up = (n: number): QueueCall => ({ form: "updater", n });

describe("trace steps", () => {
  const steps: TraceStep[] = [
    { ...step, set: { a: "0" }, logs: ["one"] },
    { ...step, set: { q: ["1"] } },
    { ...step, set: { q: [] }, logs: ["two", "three"] },
  ];

  it("a lane keeps its value until a step sets it", () => {
    expect(laneStates({ steps })).toEqual([
      { a: "0" },
      { a: "0", q: ["1"] },
      { a: "0", q: [] },
    ]);
  });

  it("collects the logs in step order", () => {
    expect(traceLogs({ steps })).toEqual(["one", "two", "three"]);
  });

  it("tells a lane nobody has set from an empty one", () => {
    expect(laneText(undefined)).toBe("none");
    expect(laneText([])).toBe("empty");
    expect(laneText(["1", "1"])).toBe("1,1");
  });
});

describe("walkQueue", () => {
  it("a plain value discards what the updaters before it built", () => {
    const steps = walkQueue(0, [up(1), up(1), { form: "value", n: 10 }, up(1)]);
    expect(steps.map((s) => s.after)).toEqual([1, 2, 10, 11]);
    expect(lastReplacement(steps)).toBe(2);
  });

  it("the same call as an updater keeps it", () => {
    const steps = walkQueue(0, [up(1), up(1), up(10), up(1)]);
    expect(steps.at(-1)?.after).toBe(13);
    expect(lastReplacement(steps)).toBe(-1);
  });

  it("count + n reads the render's count, not the result so far", () => {
    const steps = walkQueue(5, [up(1), { form: "captured", n: 10 }]);
    expect(steps.at(-1)).toEqual({ before: 6, after: 15, replaces: true });
  });

  it("the code it runs is the code it shows", () => {
    expect(queueCode(0, [up(1), { form: "captured", n: 2 }])).toContain(
      "    setCount((c) => c + 1);\n    setCount(count + 2);\n",
    );
  });
});
