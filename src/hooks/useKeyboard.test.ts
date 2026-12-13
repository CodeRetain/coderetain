import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../state/store";
import { handleKey } from "./useKeyboard";

// The global shortcut handler against the keys that reach a page without
// being meant for it: browser and OS chords, IME composition, and keys
// pressed while a modal sits over the view they would act on.

type Init = Partial<
  Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "isComposing"
  >
> & { target?: string; altGraph?: boolean };

/** A keydown on an element of the given tag (or on nothing in particular). */
function key(init: Init): KeyboardEvent {
  const tag = init.target;
  return {
    key: init.key ?? "",
    ctrlKey: init.ctrlKey ?? false,
    metaKey: init.metaKey ?? false,
    altKey: init.altKey ?? false,
    shiftKey: init.shiftKey ?? false,
    isComposing: init.isComposing ?? false,
    getModifierState: (m: string) => m === "AltGraph" && !!init.altGraph,
    preventDefault: () => undefined,
    target: {
      closest: (sel: string) =>
        tag && sel.split(",").some((s) => s.trim() === tag) ? {} : null,
    },
  } as unknown as KeyboardEvent;
}

const initialState = store.state;
let spies: Record<string, ReturnType<typeof vi.fn>>;

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  spies = {};
  for (const m of [
    "revealHint",
    "toggleMap",
    "toggleHelp",
    "runTests",
    "runExample",
    "startSession",
    "startChallenge",
    "continueAfter",
    "closeHelp",
    "goHome",
  ] as const) {
    spies[m] = vi.fn();
    vi.spyOn(store, m).mockImplementation(spies[m] as never);
  }
});
afterEach(() => {
  store.state = initialState;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const on = (patch: Partial<typeof store.state>) => {
  store.state = { ...initialState, ...patch };
};

describe("bare-key shortcuts ignore chords", () => {
  it("Cmd+1 and Ctrl+2 switch browser tabs; they reveal no hint on the review left behind", () => {
    on({ view: "challenge" });
    handleKey(key({ key: "1", metaKey: true }));
    handleKey(key({ key: "2", ctrlKey: true }));
    handleKey(key({ key: "3", altKey: true }));
    expect(spies.revealHint).not.toHaveBeenCalled();

    handleKey(key({ key: "1" }));
    expect(spies.revealHint).toHaveBeenCalledWith(1);
  });

  it("Cmd+M minimises the window without toggling the skill map", () => {
    on({ view: "home" });
    handleKey(key({ key: "m", metaKey: true }));
    handleKey(key({ key: "M", ctrlKey: true, shiftKey: true }));
    expect(spies.toggleMap).not.toHaveBeenCalled();

    handleKey(key({ key: "m" }));
    expect(spies.toggleMap).toHaveBeenCalledTimes(1);
  });

  it("AltGr is a layout key, not a chord: a ? typed with it still opens help", () => {
    on({ view: "home" });
    handleKey(key({ key: "?", ctrlKey: true, altKey: true, altGraph: true }));
    expect(spies.toggleHelp).toHaveBeenCalledTimes(1);
  });

  it("Alt+Enter on home is not a bare Enter", () => {
    on({ view: "home" });
    handleKey(key({ key: "Enter", altKey: true }));
    expect(spies.startSession).not.toHaveBeenCalled();
  });
});

describe("keys behind a modal", () => {
  it("Enter behind settings or help starts nothing on the page underneath", () => {
    on({ view: "home", settingsOpen: true });
    handleKey(key({ key: "Enter" }));
    on({ view: "lesson", helpOpen: true });
    handleKey(key({ key: "Enter" }));
    expect(spies.startSession).not.toHaveBeenCalled();
    expect(spies.startChallenge).not.toHaveBeenCalled();
  });

  it("Cmd+Enter does not grade a challenge help is covering", () => {
    on({ view: "challenge", helpOpen: true });
    handleKey(key({ key: "Enter", metaKey: true }));
    expect(spies.runTests).not.toHaveBeenCalled();
  });

  it("the skill map is a drawer, not a modal: Cmd+Enter and hints still work beside it", () => {
    on({ view: "challenge", mapOpen: true });
    handleKey(key({ key: "Enter", metaKey: true }));
    handleKey(key({ key: "1" }));
    expect(spies.runTests).toHaveBeenCalledTimes(1);
    expect(spies.revealHint).toHaveBeenCalledWith(1);
  });

  it("hint and map keys do nothing behind help", () => {
    on({ view: "challenge", helpOpen: true });
    handleKey(key({ key: "1" }));
    handleKey(key({ key: "m" }));
    expect(spies.revealHint).not.toHaveBeenCalled();
    expect(spies.toggleMap).not.toHaveBeenCalled();
    // ? still closes the help it opened
    handleKey(key({ key: "?" }));
    expect(spies.toggleHelp).toHaveBeenCalledTimes(1);
  });
});

describe("keys that belong to something else", () => {
  it("Enter on a disclosure toggles it and does not also continue past the result", () => {
    on({ view: "challenge", outcome: { kind: "pass", detail: "" } as never });
    handleKey(key({ key: "Enter", target: "summary" }));
    expect(spies.continueAfter).not.toHaveBeenCalled();
  });

  it("Enter and Esc that end an IME composition are the IME's", () => {
    on({ view: "home" });
    handleKey(key({ key: "Enter", isComposing: true }));
    on({ view: "lesson", helpOpen: true });
    handleKey(key({ key: "Escape", isComposing: true }));
    expect(spies.startSession).not.toHaveBeenCalled();
    expect(spies.closeHelp).not.toHaveBeenCalled();
  });
});

describe("keys typed into a form control", () => {
  it("a letter typed into a select picks an option; it toggles no skill map", () => {
    // a focused select uses letters for type-ahead, so the bare-key
    // shortcuts have to treat it like any other place the learner types
    on({ view: "home" });
    handleKey(key({ key: "m", target: "select" }));
    handleKey(key({ key: "?", target: "select" }));
    expect(spies.toggleMap).not.toHaveBeenCalled();
    expect(spies.toggleHelp).not.toHaveBeenCalled();
  });

  it("Escape in a select closes its list, not the page", () => {
    on({ view: "lesson" });
    handleKey(key({ key: "Escape", target: "select" }));
    expect(spies.goHome).not.toHaveBeenCalled();
  });
});
