import { describe, expect, it } from "vitest";
import type { SceneItem } from "../types";
import { sceneStates, sceneText } from "./scene";

const box: SceneItem = { id: "a", kind: "box", x: 0, y: 0, value: "0", hidden: true };

describe("sceneStates", () => {
  it("carries each change forward without touching earlier steps", () => {
    const states = sceneStates({
      steps: [
        { note: "1", set: { a: { shown: true } } },
        { note: "2", set: { a: { value: "1" }, w: { on: true } } },
        { note: "3" },
      ],
    });
    expect(states[0]).toEqual({ a: { shown: true } });
    expect(states[2]).toEqual({ a: { shown: true, value: "1" }, w: { on: true } });
  });
});

describe("sceneText", () => {
  it("reports what the picture shows", () => {
    expect(sceneText(box, {})).toBe("none");
    expect(sceneText(box, { a: { shown: true } })).toBe("0");
    expect(sceneText(box, { a: { shown: true, value: "1" } })).toBe("1");
    expect(sceneText({ ...box, hidden: false, value: undefined }, {})).toBe("shown");
    const lamp = { ...box, hidden: false, lamp: true };
    expect(sceneText(lamp, {})).toBe("off");
    expect(sceneText(lamp, { a: { on: true } })).toBe("on");
    expect(sceneText(lamp, { a: { on: true, leaked: true } })).toBe("leaked");
    expect(sceneText({ id: "w", d: "" }, { w: { on: true } })).toBe("on");
  });
});
