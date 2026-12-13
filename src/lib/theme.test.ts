import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// The appearance preferences became a store the moment a second thing showed
// them. The header toggle and the settings panel both render the theme, so
// neither can hold it in its own useState — one would go stale the instant the
// other wrote. What replaced that is a module-level cached snapshot plus a
// listener set, read through useSyncExternalStore.
//
// Two properties carry the whole design and both are easy to break by accident:
// currentAppearance() must return the *same object* until something invalidates
// it (useSyncExternalStore compares by identity and a fresh object every render
// is an infinite loop), and every path that changes what the theme resolves to
// — a write here, the OS flipping under "system", another tab — must both
// repaint the document and tell the subscribers.
//
// The module keeps its cache and listeners at module scope, so each test loads
// a fresh copy rather than reaching for a reset export that only tests would
// call.

type Theme = typeof import("./theme");

let store: Map<string, string>;
let dataset: Record<string, string>;
let cssVars: Map<string, string>;
let systemPrefersDark: boolean;
/** the handler initAppearance hands to the media query, so a test can fire it */
let onSystemChange: (() => void) | undefined;
/** the handler initAppearance hands to window, keyed by event name */
let onWindow: Map<string, (e: { key: string | null }) => void>;

const KEY = "coderetain-appearance";

async function load(): Promise<Theme> {
  vi.resetModules();
  return import("./theme");
}

/** what another tab leaves in localStorage, without touching this module */
function otherTabWrites(patch: Record<string, unknown>): void {
  store.set(KEY, JSON.stringify(patch));
}

beforeEach(() => {
  store = new Map();
  dataset = {};
  cssVars = new Map();
  systemPrefersDark = false;
  onSystemChange = undefined;
  onWindow = new Map();

  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("document", {
    documentElement: {
      dataset,
      style: { setProperty: (k: string, v: string) => void cssVars.set(k, v) },
    },
  });
  vi.stubGlobal("matchMedia", (q: string) => ({
    media: q,
    get matches() {
      return systemPrefersDark;
    },
    addEventListener: (_type: string, fn: () => void) => void (onSystemChange = fn),
  }));
  vi.stubGlobal("window", {
    addEventListener: (type: string, fn: (e: { key: string | null }) => void) =>
      void onWindow.set(type, fn),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolvedTheme", () => {
  it("hands back an explicit preference unchanged", async () => {
    const t = await load();
    expect(t.resolvedTheme({ ...t.APPEARANCE_DEFAULTS, theme: "light" })).toBe("light");
    expect(t.resolvedTheme({ ...t.APPEARANCE_DEFAULTS, theme: "dark" })).toBe("dark");
  });

  it("asks the OS what system means, both ways", async () => {
    const t = await load();
    const system = { ...t.APPEARANCE_DEFAULTS, theme: "system" as const };
    expect(t.resolvedTheme(system)).toBe("light");
    systemPrefersDark = true;
    expect(t.resolvedTheme(system)).toBe("dark");
  });

  it("agrees with what applyAppearance puts on the document", async () => {
    // the toggle's icon and the palette come from two different code paths;
    // this is the only thing stopping them disagreeing
    const t = await load();
    systemPrefersDark = true;
    const system = { ...t.APPEARANCE_DEFAULTS, theme: "system" as const };
    t.applyAppearance(system);
    expect(dataset.theme).toBe(t.resolvedTheme(system));
  });

  it("reads the live preference when called with no argument", async () => {
    const t = await load();
    otherTabWrites({ theme: "dark" });
    expect(t.resolvedTheme()).toBe("dark");
  });
});

describe("the cached snapshot", () => {
  it("is the same object until something invalidates it", async () => {
    // useSyncExternalStore compares getSnapshot by identity: a fresh object per
    // call renders forever
    const t = await load();
    expect(t.currentAppearance()).toBe(t.currentAppearance());
  });

  it("changes identity when a write changes the value", async () => {
    const t = await load();
    const before = t.currentAppearance();
    t.setAppearance({ theme: "dark" });
    expect(t.currentAppearance()).not.toBe(before);
    expect(t.currentAppearance().theme).toBe("dark");
  });

  it("hands back the very object setAppearance returned", async () => {
    const t = await load();
    const returned = t.setAppearance({ accent: "teal" });
    expect(t.currentAppearance()).toBe(returned);
  });
});

describe("setAppearance", () => {
  it("persists, applies, and notifies", async () => {
    const t = await load();
    const seen: string[] = [];
    t.subscribeAppearance(() => seen.push(t.currentAppearance().theme));

    t.setAppearance({ theme: "dark" });

    expect(JSON.parse(store.get(KEY)!)).toMatchObject({ theme: "dark" });
    expect(dataset.theme).toBe("dark");
    expect(seen).toEqual(["dark"]);
  });

  it("leaves the untouched preferences alone", async () => {
    const t = await load();
    t.setAppearance({ accent: "violet", editorSize: 16 });
    t.setAppearance({ theme: "dark" });
    const a = t.currentAppearance();
    expect(a).toMatchObject({ theme: "dark", accent: "violet", editorSize: 16 });
  });

  it("still clamps the editor size now that it merges from the cache", async () => {
    const t = await load();
    expect(t.setAppearance({ editorSize: 99 }).editorSize).toBe(t.EDITOR_SIZE.max);
    expect(t.setAppearance({ editorSize: 2 }).editorSize).toBe(t.EDITOR_SIZE.min);
  });

  it("stops calling a listener that unsubscribed", async () => {
    const t = await load();
    const fn = vi.fn();
    t.subscribeAppearance(fn)();
    t.setAppearance({ theme: "dark" });
    expect(fn).not.toHaveBeenCalled();
  });

  it("applies for the session when localStorage refuses the write", async () => {
    // private mode: the preference can't be saved, but the page must not stay
    // the wrong color for the rest of the visit
    const t = await load();
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    });
    expect(() => t.setAppearance({ theme: "dark" })).not.toThrow();
    expect(dataset.theme).toBe("dark");
    expect(t.currentAppearance().theme).toBe("dark");
  });
});

describe("the OS changing under a system preference", () => {
  it("repaints and notifies, though the stored preference never moved", async () => {
    const t = await load();
    t.setAppearance({ theme: "system" });
    t.initAppearance();
    const fn = vi.fn();
    t.subscribeAppearance(fn);

    systemPrefersDark = true;
    onSystemChange?.();

    expect(dataset.theme).toBe("dark");
    expect(t.currentAppearance().theme).toBe("system");
    expect(t.resolvedTheme()).toBe("dark");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("ignores the OS when the learner picked a theme outright", async () => {
    const t = await load();
    t.setAppearance({ theme: "light" });
    t.initAppearance();
    const fn = vi.fn();
    t.subscribeAppearance(fn);

    systemPrefersDark = true;
    onSystemChange?.();

    expect(dataset.theme).toBe("light");
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("another tab writing the preference", () => {
  const fireStorage = (key: string | null): void => {
    onWindow.get("storage")?.({ key });
  };

  it("adopts the write, repaints, and notifies", async () => {
    const t = await load();
    t.initAppearance();
    const fn = vi.fn();
    t.subscribeAppearance(fn);
    t.currentAppearance(); // a mounted toggle has read the snapshot by now

    otherTabWrites({ theme: "dark", accent: "rose" });
    fireStorage(KEY);

    // the cache has to be dropped before the document is painted from it, or
    // this tab repaints itself in the color it already had
    expect(dataset.theme).toBe("dark");
    expect(dataset.accent).toBe("rose");
    expect(t.currentAppearance()).toMatchObject({ theme: "dark", accent: "rose" });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("leaves everything alone for an unrelated key", async () => {
    const t = await load();
    t.initAppearance();
    const fn = vi.fn();
    t.subscribeAppearance(fn);
    t.currentAppearance();

    otherTabWrites({ theme: "dark" });
    fireStorage("coderetain-v1");

    expect(dataset.theme).toBe("light");
    expect(t.currentAppearance().theme).toBe("light");
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("initAppearance", () => {
  it("paints the stored preference before anything renders", async () => {
    const t = await load();
    otherTabWrites({ theme: "dark", accent: "teal", codeFont: "fira", editorSize: 15 });
    t.initAppearance();
    expect(dataset.theme).toBe("dark");
    expect(dataset.accent).toBe("teal");
    expect(dataset.codefont).toBe("fira");
    expect(cssVars.get("--efs")).toBe("15px");
  });

  it("survives a browser with no matchMedia", async () => {
    vi.stubGlobal("matchMedia", undefined);
    const t = await load();
    expect(() => t.initAppearance()).not.toThrow();
    expect(dataset.theme).toBe("light");
  });
});

describe("the default accent", () => {
  it("reads the old stored amber default as the theme's own accent", async () => {
    // amber was the default before the accent followed the theme; a learner who
    // never picked a color has it saved, and must land on the new default
    // rather than on a value the stylesheet no longer has a block for
    otherTabWrites({ theme: "dark", accent: "amber" });
    const t = await load();
    expect(t.currentAppearance().accent).toBe("default");
    t.applyAppearance(t.currentAppearance());
    expect(dataset.accent).toBeUndefined();
  });

  it("takes the accent attribute off when the default is chosen again", async () => {
    const t = await load();
    t.setAppearance({ accent: "violet" });
    expect(dataset.accent).toBe("violet");
    t.setAppearance({ accent: "default" });
    expect(dataset.accent).toBeUndefined();
  });
});
