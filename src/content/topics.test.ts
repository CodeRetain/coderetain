import { describe, it, expect } from "vitest";
import { TOPICS, resolveTopic } from "./topics";

const normalize = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, " ");

// Near-duplicates confirmed in the content before this registry existed —
// singular/plural, hyphen/space, and abbreviation/full-name spellings of the
// same idea. Each pair must land on one canonical topic, not two rows.
const KNOWN_DUPLICATE_PAIRS: [string, string][] = [
  ["closure", "closures"],
  ["binding", "bindings"],
  ["call-site", "call-sites"],
  ["event loop", "event-loop"],
  ["tdz", "temporal dead zone (tdz)"],
  ["type guard", "type-guards"],
  ["shape", "shapes"],
  ["cached", "caching"],
  ["derived state", "derived value"],
  ["truthiness", "truthy / falsy"],
  ["union type", "unions"],
  ["watch", "watcher"],
  ["updater function", "functional updater"],
  ["structural-typing", "structural vs nominal typing"],
];

describe("topic registry", () => {
  it("has a nonempty id and label on every entry", () => {
    for (const t of TOPICS) {
      expect(t.id.trim().length, "empty id").toBeGreaterThan(0);
      expect(t.label.trim().length, `topic "${t.id}" has an empty label`).toBeGreaterThan(
        0,
      );
    }
  });

  it("has unique ids", () => {
    const ids = TOPICS.map((t) => t.id);
    expect(new Set(ids).size, "duplicate id in TOPICS").toBe(ids.length);
  });

  it("has no two entries whose normalized id/aliases collide", () => {
    const owner = new Map<string, string>();
    for (const t of TOPICS) {
      for (const key of [t.id, ...t.aliases]) {
        const n = normalize(key);
        const prev = owner.get(n);
        expect(prev, `"${key}" claimed by both "${prev}" and "${t.id}"`).toBeUndefined();
        owner.set(n, t.id);
      }
    }
  });

  it("resolves every alias and id back to its own entry", () => {
    for (const t of TOPICS) {
      expect(resolveTopic(t.id)?.id).toBe(t.id);
      for (const alias of t.aliases) expect(resolveTopic(alias)?.id).toBe(t.id);
    }
  });

  it("collapses every known near-duplicate pair onto a single topic", () => {
    for (const [a, b] of KNOWN_DUPLICATE_PAIRS) {
      const topicA = resolveTopic(a);
      const topicB = resolveTopic(b);
      expect(topicA, `"${a}" does not resolve`).toBeDefined();
      expect(topicB, `"${b}" does not resolve`).toBeDefined();
      expect(topicA!.id, `"${a}" and "${b}" resolved to different topics`).toBe(
        topicB!.id,
      );
    }
  });

  it("is unmoved by case and surrounding whitespace", () => {
    expect(resolveTopic(" Closures ")?.id).toBe("closure");
    expect(resolveTopic("CLOSURE")?.id).toBe("closure");
  });
});
