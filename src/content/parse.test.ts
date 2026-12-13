import { describe, it, expect } from "vitest";
import { norm } from "./parse";

// The predict pane's format note (src/components/challenge/PredictPane.tsx)
// tells the learner exactly which differences the grader forgives. These are
// those sentences, held to the function that does the forgiving.
describe("norm, as the predict format note describes it", () => {
  it("ignores spaces at the start and end of a line", () => {
    expect(norm("   handler sees 1  ")).toBe(norm("handler sees 1"));
  });

  it("counts several spaces in a row as one", () => {
    expect(norm("three values   -> 1")).toBe(norm("three values -> 1"));
  });

  it("does not ignore spacing between words", () => {
    expect(norm("a b")).not.toBe(norm("ab"));
  });

  it("does not ignore case or punctuation", () => {
    expect(norm("Done.")).not.toBe(norm("done"));
  });

  it("turns a blank line into nothing, which the grader skips", () => {
    expect(norm("   ")).toBe("");
  });
});
