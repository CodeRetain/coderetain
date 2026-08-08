import { describe, it, expect } from "vitest";
import {
  CONCEPTS,
  TRACKS,
  challengeCue,
  challengeHeading,
  conceptById,
} from "./concepts";
import type { StabilityTier } from "../engine/tiers";
import type { Concept, Item, ItemKind } from "../types";

// How much a challenge is allowed to say about itself, as tests.
//
// The product's whole claim is retrieval, and a heading that names the mechanism
// has already done the retrieval: "Dependency arrays & Object.is / Fix the
// object dependency" leaves only the syntax. That is right while a concept is
// being learned and wrong once it is held, so what these pin down is that the
// three tiers really do differ, that the blind tier leaks nothing, and that the
// hidden thing is handed back afterwards.

const TIERS: StabilityTier[] = ["learning", "holding", "durable"];

const react = () => {
  const c = conceptById("r-deps");
  if (!c) throw new Error("no r-deps in the registry");
  return c;
};

/** Every kind that ships, so the generic-title map cannot fall behind the union. */
const SHIPPED_KINDS = (): ItemKind[] => {
  const kinds = new Set<ItemKind>();
  for (const c of CONCEPTS) for (const it of [c.intro, ...c.variants]) kinds.add(it.kind);
  return [...kinds];
};

describe("cue level by tier", () => {
  it("learning says everything: track position, concept, authored item title", () => {
    const c = react();
    const cue = challengeCue(c, c.intro, "learning");
    expect(cue.heading).toBe(challengeHeading(c));
    expect(cue.heading).toContain(c.title);
    expect(cue.title).toBe(c.intro.title);
    expect(cue.reveal).toBeNull();
  });

  it("holding drops the concept and keeps the track", () => {
    const c = react();
    const cue = challengeCue(c, c.intro, "holding");
    const label = TRACKS.find((t) => t.id === c.track)!.label;
    expect(cue.heading).toBe(`${label} review`);
    expect(cue.heading).not.toContain(c.title);
    // the item title is still descriptive at this tier
    expect(cue.title).toBe(c.intro.title);
    expect(cue.reveal).toBeNull();
  });

  it("durable names neither the concept nor the item, and says so afterwards", () => {
    const c = react();
    const cue = challengeCue(c, c.intro, "durable");
    expect(cue.heading).toBe("");
    expect(cue.title).not.toBe(c.intro.title);
    expect(cue.reveal).toBe(`This tested ${c.title}.`);
  });

  it("an authored blindTitle wins over the generic one", () => {
    const c = react();
    const item = { ...c.intro, blindTitle: "Fix the unnecessary requests" } as Item;
    expect(challengeCue(c, item, "durable").title).toBe("Fix the unnecessary requests");
  });

  it("every kind that ships has a generic blind title, and none of them is empty", () => {
    const c = react();
    for (const kind of SHIPPED_KINDS()) {
      const item = { ...c.intro, kind } as Item;
      const title = challengeCue(c, item, "durable").title;
      expect(title, `no generic title for kind '${kind}'`).toBeTruthy();
      expect(title.length).toBeGreaterThan(3);
    }
  });
});

describe("nothing leaks at the blind tier", () => {
  const leaks = (c: Concept, text: string) => {
    const lower = text.toLowerCase();
    return (
      lower.includes(c.title.toLowerCase()) || lower.includes(c.lessonTitle.toLowerCase())
    );
  };

  it("no shipped item's blind heading or title names its concept", () => {
    const offenders: string[] = [];
    for (const c of CONCEPTS) {
      for (const it of [c.intro, ...c.variants]) {
        const cue = challengeCue(c, it, "durable");
        if (leaks(c, `${cue.heading} ${cue.title}`)) offenders.push(it.key);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("and the mechanism is revealed at exactly one tier", () => {
    const c = react();
    const revealed = TIERS.filter((t) => challengeCue(c, c.intro, t).reveal !== null);
    expect(revealed).toEqual(["durable"]);
  });
});
