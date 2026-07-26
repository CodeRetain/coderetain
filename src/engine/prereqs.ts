import type { Concept, MemoryState } from "../types";

// Prerequisite-graph reads. `meta.prerequisites` has been validated content
// since the metadata pass (resolvable, in-track, acyclic — src/content/meta.test.ts);
// this is the first code that acts on it.
//
// "Completed" means one thing only: the learner passed the concept's intro
// challenge, which is the sole writer of reps > 0. Opening a lesson, reading
// it, or failing the challenge does not count.

export const isCompleted = (mem: Record<string, MemoryState>, id: string): boolean =>
  (mem[id]?.reps ?? 0) > 0;

/**
 * Every concept standing between the learner and this one, in curriculum order.
 *
 * Transitive, with one stop rule: a completed prerequisite closes its whole
 * subtree — the learner proved that branch, so its own ancestors stop
 * mattering. An incomplete one drags in the ancestors it was itself built on,
 * which is what keeps a two-hop gap ("you did B, but B assumed A") visible
 * instead of silently recommending work resting on nothing.
 */
export function unmetPrerequisites(
  concepts: Concept[],
  concept: Concept,
  mem: Record<string, MemoryState>,
): Concept[] {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const order = new Map(concepts.map((c, i) => [c.id, i]));
  const found = new Set<string>();
  const walk = (c: Concept) => {
    for (const id of c.meta.prerequisites) {
      if (isCompleted(mem, id) || found.has(id)) continue;
      const p = byId.get(id);
      if (!p) continue; // unknown id: content tests catch it, the UI shouldn't crash
      found.add(id);
      walk(p);
    }
  };
  walk(concept);
  return [...found]
    .map((id) => byId.get(id)!)
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** Ready to be recommended: every prerequisite behind it is completed. */
export const isUnlocked = (
  concepts: Concept[],
  concept: Concept,
  mem: Record<string, MemoryState>,
): boolean => unmetPrerequisites(concepts, concept, mem).length === 0;
