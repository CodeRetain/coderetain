import { readFileSync } from "node:fs";
import {
  SITE_ORIGIN,
  extractHead,
  injectHead,
  renderHead,
  staticRoutes,
} from "../../scripts/head-lib";
import { describe, it, expect } from "vitest";
import { CONCEPTS, TRACKS } from "../content/concepts";
import {
  HOME,
  PRIVACY,
  SHARE_IMAGE,
  TOPICS,
  backLabel,
  backRouteFor,
  conceptRoute,
  conceptSlug,
  descriptionFor,
  metaFor,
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
    expect(conceptRoute("closures")).toEqual({
      kind: "concept",
      trackId: "js",
      conceptId: "closures",
    });
    expect(conceptRoute("r-stale")).toEqual({
      kind: "concept",
      trackId: "react",
      conceptId: "r-stale",
    });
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
    expect(parsePath("//javascript//closures/")).toEqual(
      parsePath("/javascript/closures"),
    );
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
    expect(parsePath("/javascript/nope")).toEqual({
      kind: "notFound",
      path: "/javascript/nope",
    });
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

describe("backRouteFor", () => {
  const closures = conceptRoute("closures")!;
  const jsTrack = { kind: "track", trackId: "js" } as const;

  it("returns to the track page the learner arrived from", () => {
    expect(backRouteFor(closures, jsTrack)).toEqual(jsTrack);
  });

  it("returns home when home is where they arrived from", () => {
    expect(backRouteFor(closures, HOME)).toEqual(HOME);
  });

  it("falls back to the concept's own track when there is no origin", () => {
    expect(backRouteFor(closures, null)).toEqual(jsTrack);
    expect(backRouteFor(conceptRoute("r-stale")!, null)).toEqual({
      kind: "track",
      trackId: "react",
    });
  });

  it("discards an origin from a different track", () => {
    expect(backRouteFor(closures, { kind: "track", trackId: "react" })).toEqual(jsTrack);
  });

  it("discards an origin that isn't an index page", () => {
    expect(backRouteFor(closures, conceptRoute("coercion"))).toEqual(jsTrack);
    expect(backRouteFor(closures, PRIVACY)).toEqual(jsTrack);
    expect(backRouteFor(closures, { kind: "notFound", path: "/x" })).toEqual(jsTrack);
  });

  it("resolves to a route that actually exists, for every concept", () => {
    for (const c of CONCEPTS) {
      const back = backRouteFor(conceptRoute(c.id)!, null);
      expect(parsePath(pathFor(back))).toEqual(back);
    }
  });

  it("leads home from anything that isn't a concept page", () => {
    expect(backRouteFor(HOME, null)).toEqual(HOME);
    expect(backRouteFor(jsTrack, null)).toEqual(HOME);
    expect(backRouteFor({ kind: "notFound", path: "/x" }, jsTrack)).toEqual(HOME);
  });

  it("names its destination", () => {
    expect(backLabel(jsTrack)).toBe("JavaScript");
    expect(backLabel({ kind: "track", trackId: "ts" })).toBe("TypeScript");
    expect(backLabel(HOME)).toBe("all concepts");
  });
});

describe("the topic index route", () => {
  it("round-trips, and tolerates the same spellings every route does", () => {
    expect(parsePath("/topics")).toEqual(TOPICS);
    expect(parsePath("/Topics/")).toEqual(TOPICS);
    expect(pathFor(TOPICS)).toBe("/topics");
    expect(titleFor(TOPICS)).toBe("Topics · CodeRetain");
  });

  it("does not collide with a track slug", () => {
    expect(trackFromSlug("topics")).toBeNull();
  });
});

describe("per-route metadata", () => {
  it("gives every route a distinct, non-empty description", () => {
    const routes = [
      HOME,
      PRIVACY,
      TOPICS,
      ...TRACKS.map((t) => ({ kind: "track", trackId: t.id }) as const),
      ...CONCEPTS.map((c) => conceptRoute(c.id)!),
    ];
    const seen = new Set<string>();
    for (const r of routes) {
      const d = descriptionFor(r);
      expect(d.length).toBeGreaterThan(40);
      expect(seen.has(d)).toBe(false);
      seen.add(d);
    }
  });

  it("a concept description leads with the concept's own summary", () => {
    const c = CONCEPTS.find((x) => x.id === "closures")!;
    expect(descriptionFor(conceptRoute("closures")!).startsWith(c.short)).toBe(true);
  });

  it("a track description carries the track blurb and its concept count", () => {
    const d = descriptionFor({ kind: "track", trackId: "js" });
    expect(d).toContain(TRACKS[0].blurb);
    expect(d).toContain(`${CONCEPTS.filter((c) => c.track === "js").length} concepts`);
  });

  it("og:url is absolute and canonical, og:type marks lessons as articles", () => {
    const origin = "https://coderetain.dev";
    expect(metaFor(HOME, origin).url).toBe("https://coderetain.dev/");
    expect(metaFor(conceptRoute("closures")!, origin).url).toBe(
      "https://coderetain.dev/javascript/closures",
    );
    expect(metaFor(conceptRoute("closures")!, origin).type).toBe("article");
    expect(metaFor({ kind: "track", trackId: "js" }, origin).type).toBe("website");
    expect(metaFor(HOME, origin).type).toBe("website");
  });

  it("the share title spells out what home is, where the tab title can't", () => {
    const m = metaFor(HOME, "");
    expect(m.title).toBe("CodeRetain");
    expect(m.shareTitle).toContain("stop relearning");
    const c = metaFor(conceptRoute("closures")!, "");
    expect(c.shareTitle).toBe(c.title);
  });

  // index.html is what a crawler that doesn't run JavaScript reads, and until
  // the prerender step it was what one read on EVERY path. The block between
  // the sentinels is generated from this same metaFor, so the committed file
  // is compared against a fresh render rather than spot-checked: the og: and
  // twitter: copies had already drifted two graded items behind the
  // description above them, and a spot check is what let them.
  it("index.html's head block is exactly what the generator renders", () => {
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    expect(extractHead(html)).toBe(renderHead(HOME));
  });

  // A link unfurler reads the tags and fetches the file; nothing checks that
  // the two agree. A relative og:image is ignored outright, a card told the
  // wrong size is laid out for it and then cropped, and a tag pointing at a
  // file that was never committed is a broken image on every shared link.
  it("every route's share image is absolute, sized, and the file it names", () => {
    const png = readFileSync(new URL(`../../public${SHARE_IMAGE.path}`, import.meta.url));
    // PNG signature, then IHDR: width and height are its first two fields
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(SHARE_IMAGE.width);
    expect(png.readUInt32BE(20)).toBe(SHARE_IMAGE.height);

    const url = `${SITE_ORIGIN}${SHARE_IMAGE.path}`;
    for (const route of staticRoutes()) {
      const head = renderHead(route);
      expect(head).toContain(`<meta property="og:image" content="${url}" />`);
      expect(head).toContain(`<meta name="twitter:image" content="${url}" />`);
      expect(head).toContain(
        `<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`,
      );
      expect(head).toContain(
        `<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`,
      );
      // the large card is only honest once there is an image to fill it
      expect(head).toContain(
        '<meta name="twitter:card" content="summary_large_image" />',
      );
    }
  });

  it("every shareable route is prerendered, and no other route is", () => {
    const paths = staticRoutes().map(pathFor);
    expect(paths).toContain("/");
    expect(paths).toContain("/privacy");
    expect(paths).toContain("/topics");
    expect(paths).toContain("/javascript");
    expect(paths).toContain("/javascript/closures");
    expect(new Set(paths).size).toBe(paths.length);
    // home, privacy, topics, one per track, one per concept — nothing else
    // has a URL
    expect(paths).toHaveLength(3 + TRACKS.length + CONCEPTS.length);
    // and every one of them parses back to the route it was rendered for
    for (const route of staticRoutes()) {
      expect(parsePath(pathFor(route))).toEqual(route);
    }
  });

  it("each prerendered head carries its own route, not home's", () => {
    const home = renderHead(HOME);
    const concept = renderHead(conceptRoute("closures")!);
    expect(concept).not.toBe(home);
    expect(concept).toContain(
      "<title>Understanding closures and captured variables · CodeRetain</title>",
    );
    // a title with markup characters in it reaches the head escaped
    expect(renderHead(conceptRoute("promises")!)).toContain(
      "<title>Promises &amp; the microtask queue · CodeRetain</title>",
    );
    expect(concept).toContain('content="article"');
    expect(concept).toContain(`href="${SITE_ORIGIN}/javascript/closures"`);
    expect(concept).not.toContain("stop relearning");
    // home stays a website, and stays at the origin root
    expect(home).toContain('content="website"');
    expect(home).toContain(`href="${SITE_ORIGIN}/"`);
  });

  it("a title with markup characters in it is escaped, not emitted raw", () => {
    // this & call-sites, == vs === & coercion: ampersands are ordinary in
    // this curriculum, and an unescaped one is an invalid attribute value
    const block = renderHead(conceptRoute("this")!);
    expect(block).toContain("&amp;");
    expect(block).not.toMatch(/content="[^"]*&(?!amp;|lt;|gt;|quot;)/);
    for (const route of staticRoutes()) {
      expect(renderHead(route)).not.toMatch(/content="[^"]*&(?!amp;|lt;|gt;|quot;)/);
    }
  });

  it("injectHead replaces the block and leaves the rest of the document alone", () => {
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
    const swapped = injectHead(html, renderHead(PRIVACY));
    expect(extractHead(swapped)).toBe(renderHead(PRIVACY));
    expect(swapped).toContain('<div id="root"></div>');
    expect(swapped).toContain('<meta charset="utf-8" />');
    // idempotent: rendering home back in restores the file byte for byte
    expect(injectHead(swapped, renderHead(HOME))).toBe(html);
  });
});
