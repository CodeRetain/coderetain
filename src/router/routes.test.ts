import { describe, it, expect } from "vitest";
import { CONCEPTS, TRACKS } from "../content/concepts";
import {
  HOME,
  PRIVACY,
  conceptRoute,
  conceptSlug,
  parsePath,
  pathFor,
  titleFor,
  trackFromSlug,
  trackSlug,
} from "./routes";

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe("slug resolution", () => {
  it("track slugs read as words, not internal ids", () => {
    expect(trackSlug("js")).toBe("javascript");
    expect(trackSlug("ts")).toBe("typescript");
    expect(trackSlug("react")).toBe("react");
    expect(trackSlug("vue")).toBe("vue");
  });

  it("every track slug is stable kebab-case and resolves back", () => {
    for (const t of TRACKS) {
      const slug = trackSlug(t.id);
      expect(slug).toMatch(SLUG_RE);
      expect(trackFromSlug(slug)).toBe(t.id);
    }
  });

  it("short track ids are accepted as aliases", () => {
    for (const t of TRACKS) expect(trackFromSlug(t.id)).toBe(t.id);
    expect(trackFromSlug("elm")).toBeNull();
  });

  it("concept slugs are the content ids: kebab-case and globally unique", () => {
    const seen = new Set<string>();
    for (const c of CONCEPTS) {
      const slug = conceptSlug(c);
      expect(slug).toBe(c.id);
      expect(slug).toMatch(SLUG_RE);
      expect(seen.has(slug)).toBe(false);
      seen.add(slug);
    }
  });

  it("conceptRoute finds the concept's own track", () => {
    expect(conceptRoute("closures")).toEqual({ kind: "concept", trackId: "js", conceptId: "closures" });
    expect(conceptRoute("r-stale")).toEqual({ kind: "concept", trackId: "react", conceptId: "r-stale" });
    expect(conceptRoute("no-such-concept")).toBeNull();
  });
});

describe("parsePath", () => {
  it("root paths mean home", () => {
    expect(parsePath("/")).toEqual(HOME);
    expect(parsePath("")).toEqual(HOME);
    expect(parsePath("/index.html")).toEqual(HOME);
  });

  it("/privacy is the privacy view", () => {
    expect(parsePath("/privacy")).toEqual(PRIVACY);
  });

  it("one segment is a track page", () => {
    expect(parsePath("/javascript")).toEqual({ kind: "track", trackId: "js" });
    expect(parsePath("/typescript")).toEqual({ kind: "track", trackId: "ts" });
  });

  it("two segments are a concept page", () => {
    expect(parsePath("/javascript/closures")).toEqual({
      kind: "concept",
      trackId: "js",
      conceptId: "closures",
    });
  });

  it("tolerates case, trailing and doubled slashes, and percent-encoding", () => {
    expect(parsePath("/JavaScript/Closures")).toEqual(parsePath("/javascript/closures"));
    expect(parsePath("/javascript/")).toEqual({ kind: "track", trackId: "js" });
    expect(parsePath("//javascript//closures/")).toEqual(parsePath("/javascript/closures"));
    expect(parsePath("/java%73cript")).toEqual({ kind: "track", trackId: "js" });
  });

  it("ignores a query or hash pasted onto the path", () => {
    expect(parsePath("/javascript?demo=1")).toEqual({ kind: "track", trackId: "js" });
    expect(parsePath("/privacy#top")).toEqual(PRIVACY);
  });

  it("accepts short-id track aliases in concept paths", () => {
    expect(parsePath("/js/closures")).toEqual(parsePath("/javascript/closures"));
  });

  it("unknown paths are notFound and keep the original path", () => {
    expect(parsePath("/nope")).toEqual({ kind: "notFound", path: "/nope" });
    expect(parsePath("/javascript/nope")).toEqual({ kind: "notFound", path: "/javascript/nope" });
    expect(parsePath("/javascript/closures/extra")).toEqual({
      kind: "notFound",
      path: "/javascript/closures/extra",
    });
  });

  it("a concept under the wrong track is a 404 — one canonical URL each", () => {
    expect(parsePath("/react/closures").kind).toBe("notFound");
    expect(parsePath("/javascript/r-stale").kind).toBe("notFound");
  });

  it("malformed percent-escapes fall through to notFound without throwing", () => {
    expect(parsePath("/%E0%A4%A").kind).toBe("notFound");
  });
});

describe("pathFor", () => {
  it("renders canonical paths", () => {
    expect(pathFor(HOME)).toBe("/");
    expect(pathFor(PRIVACY)).toBe("/privacy");
    expect(pathFor({ kind: "track", trackId: "js" })).toBe("/javascript");
    expect(pathFor({ kind: "concept", trackId: "js", conceptId: "closures" })).toBe(
      "/javascript/closures",
    );
    expect(pathFor({ kind: "notFound", path: "/xyz" })).toBe("/xyz");
  });

  it("round-trips every concept and track in the registry", () => {
    const paths = new Set<string>();
    for (const c of CONCEPTS) {
      const route = conceptRoute(c.id)!;
      const path = pathFor(route);
      expect(paths.has(path)).toBe(false);
      paths.add(path);
      expect(parsePath(path)).toEqual(route);
    }
    for (const t of TRACKS) {
      const route = { kind: "track", trackId: t.id } as const;
      expect(parsePath(pathFor(route))).toEqual(route);
    }
  });
});

describe("titleFor", () => {
  it("names the view and always carries the app name", () => {
    expect(titleFor(HOME)).toBe("CodeRetain");
    expect(titleFor(PRIVACY)).toBe("Privacy · CodeRetain");
    expect(titleFor({ kind: "track", trackId: "js" })).toBe("JavaScript · CodeRetain");
    const closures = CONCEPTS.find((c) => c.id === "closures")!;
    expect(titleFor(conceptRoute("closures")!)).toBe(`${closures.title} · CodeRetain`);
    expect(titleFor({ kind: "notFound", path: "/x" })).toContain("not found");
    for (const c of CONCEPTS) {
      expect(titleFor(conceptRoute(c.id)!)).toContain(c.title);
    }
  });
});
