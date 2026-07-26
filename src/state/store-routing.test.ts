import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Store } from "./store";
import { HOME } from "../router/routes";

// Route → view wiring at the store level: what a refresh or a back/forward
// step applies (applyPath) and what internal navigation sets. Runs without a
// window, exactly like a boot where the History API isn't reachable — the
// view logic must not depend on it.

let map: Map<string, string>;

function makeStore(): Store {
  return new Store(() => ({
    run: async () => ({ results: [{ name: "t", pass: true }] }),
    probe: async () => true,
  }));
}

beforeEach(() => {
  map = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("applyPath (refresh / popstate)", () => {
  it("restores the exact view a path names", () => {
    const s = makeStore();
    s.init();
    expect(s.state.view).toBe("home");

    s.applyPath("/javascript/closures");
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe("closures");
    expect(s.state.trackId).toBe("js");

    s.applyPath("/react");
    expect(s.state.view).toBe("track");
    expect(s.state.trackId).toBe("react");
    expect(s.state.conceptId).toBeNull();

    s.applyPath("/privacy");
    expect(s.state.view).toBe("privacy");

    s.applyPath("/");
    expect(s.state.view).toBe("home");
  });

  it("renders notFound for a path outside the route table", () => {
    const s = makeStore();
    s.init();
    s.applyPath("/definitely/not/a/page");
    expect(s.state.view).toBe("notFound");
    expect(s.state.conceptId).toBeNull();
  });

  it("clears transient challenge state when a route arrives mid-session", async () => {
    const s = makeStore();
    s.init();
    const c = s.concepts.find((x) => x.variants[0].kind !== "predict")!;
    s.reviewNow(c.id);
    await s.runTests();
    expect(s.state.view).toBe("challenge");
    expect(s.state.passed).toBe(true);

    s.applyPath("/"); // back button out of a running review
    expect(s.state.view).toBe("home");
    expect(s.state.passed).toBe(false);
    expect(s.state.results).toBeNull();
    expect(s.state.outcome).toBeNull();
  });
});

describe("internal navigation", () => {
  it("openTrack / openLesson / goHome set the routed views", () => {
    const s = makeStore();
    s.init();

    s.openTrack("vue");
    expect(s.state.view).toBe("track");
    expect(s.state.trackId).toBe("vue");

    s.openLesson("v-ref");
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe("v-ref");
    expect(s.state.trackId).toBe("vue");

    s.goHome();
    expect(s.state.view).toBe("home");
    expect(s.state.conceptId).toBeNull();
    expect(s.state.trackId).toBeNull();
  });

  it("openLesson ignores ids missing from the registry", () => {
    const s = makeStore();
    s.init();
    s.openLesson("not-a-concept");
    expect(s.state.view).toBe("home");
  });

  it("a challenge keeps its concept as the addressable location", () => {
    const s = makeStore();
    s.init();
    s.openLesson("closures");
    s.startChallenge();
    expect(s.state.view).toBe("challenge");
    // what a refresh of the current URL would restore
    s.applyPath("/javascript/closures");
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe("closures");
  });
});

// The in-app back control on a lesson. Distinct from the browser back button,
// which never consults any of this — it replays history through popstate.
describe("back-target resolution", () => {
  it("returns to the track page the lesson was opened from", () => {
    const s = makeStore();
    s.init();
    s.openTrack("react");
    s.openLesson("r-stale");
    expect(s.backRoute()).toEqual({ kind: "track", trackId: "react" });
  });

  it("returns home when the lesson was opened from home", () => {
    const s = makeStore();
    s.init();
    s.openLesson("closures");
    expect(s.backRoute()).toEqual(HOME);
  });

  it("falls back to the concept's own track on a deep link", () => {
    const s = makeStore();
    s.init();
    s.applyPath("/javascript/closures");
    expect(s.backRoute()).toEqual({ kind: "track", trackId: "js" });
  });

  it("falls back to the concept's own track after a lesson-to-lesson jump", () => {
    const s = makeStore();
    s.init();
    s.openTrack("js");
    s.openLesson("closures");
    // the skill map reaches any concept from anywhere, including another track
    s.openLesson("r-stale");
    expect(s.backRoute()).toEqual({ kind: "track", trackId: "react" });
  });

  it("forgets the origin when the browser walks history", () => {
    const s = makeStore();
    s.init();
    s.openLesson("closures"); // origin: home
    s.applyPath("/javascript/closures"); // a popstate replay knows nothing
    expect(s.backRoute()).toEqual({ kind: "track", trackId: "js" });
  });

  it("leads home from views that have no concept", () => {
    const s = makeStore();
    s.init();
    expect(s.backRoute()).toEqual(HOME);
    s.openTrack("vue");
    expect(s.backRoute()).toEqual(HOME);
    s.applyPath("/definitely/not/a/page");
    expect(s.backRoute()).toEqual(HOME);
  });

  it("survives a challenge, which keeps the concept as its location", () => {
    const s = makeStore();
    s.init();
    s.openTrack("vue");
    s.openLesson("v-ref");
    s.startChallenge();
    expect(s.backRoute()).toEqual({ kind: "track", trackId: "vue" });
  });
});

describe("init with a window (deep link)", () => {
  it("boots on the URL's view, canonicalises aliases, pushes on nav, replays on popstate", () => {
    const listeners: Record<string, () => void> = {};
    const loc = { pathname: "/js/closures", search: "?demo=1" };
    const apply = (url: string) => {
      const [p, q] = url.split("?");
      loc.pathname = p;
      loc.search = q ? `?${q}` : "";
    };
    const history = {
      replaced: [] as string[],
      pushed: [] as string[],
      replaceState(_s: unknown, _t: string, url: string) {
        this.replaced.push(url);
        apply(url);
      },
      pushState(_s: unknown, _t: string, url: string) {
        this.pushed.push(url);
        apply(url);
      },
    };
    vi.stubGlobal("window", {
      location: loc,
      history,
      addEventListener: (k: string, fn: () => void) => {
        listeners[k] = fn;
      },
    });
    vi.stubGlobal("document", { title: "", addEventListener: () => {} });

    const s = makeStore();
    s.init();
    // the /js alias renders the lesson and the bar is rewritten in place
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe("closures");
    expect(history.replaced).toEqual(["/javascript/closures?demo=1"]);
    expect(document.title).toContain("Closures");
    expect(s.state.demoTools).toBe(true); // ?demo=1 rode along

    // internal nav pushes exactly one entry and keeps the query string
    s.goHome();
    expect(history.pushed).toEqual(["/?demo=1"]);
    expect(s.state.view).toBe("home");
    expect(document.title).toBe("CodeRetain");

    // browser back: the URL changes first, popstate replays the view
    loc.pathname = "/javascript/closures";
    listeners["popstate"]();
    expect(s.state.view).toBe("lesson");
    expect(s.state.conceptId).toBe("closures");
    expect(document.title).toContain("Closures");
  });
});
