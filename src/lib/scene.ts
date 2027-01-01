import type { SceneChange, SceneItem, SceneView, SceneWire } from "../types";

export type SceneState = Record<string, SceneChange>;

/** How every item and wire looks at each step, carrying changes forward. */
export function sceneStates(view: Pick<SceneView, "steps">): SceneState[] {
  let now: SceneState = {};
  return view.steps.map((s) => {
    now = { ...now };
    for (const [id, change] of Object.entries(s.set ?? {}))
      now[id] = { ...now[id], ...change };
    return now;
  });
}

export const isShown = (item: SceneItem, state: SceneState): boolean =>
  state[item.id]?.shown ?? !item.hidden;

/** What the picture claims about one item or wire, as `probe` reports it. */
export function sceneText(part: SceneItem | SceneWire, state: SceneState): string {
  const now = state[part.id];
  if (!("kind" in part)) return now?.on ? "on" : "off";
  if (!isShown(part, state)) return "none";
  if (part.lamp) return !now?.on ? "off" : now.leaked ? "leaked" : "on";
  return now?.value ?? part.value ?? "shown";
}

/** How long Play stays on a step: long enough to read the note and look up. */
export const readingTime = (note: string): number => Math.max(3200, note.length * 50);
