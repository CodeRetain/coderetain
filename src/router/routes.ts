import { CONCEPTS, TRACKS, topicIndex } from "../content/concepts";
import { CONTENT_COUNTS } from "../content/counts.generated";
import type { Concept, TrackId } from "../types";

// Path routing without a router dependency. This module is deliberately pure:
// it maps pathname strings to Route values and back, and owns the slug scheme.
// The store does the History API side (pushState on navigation, popstate →
// applyPath); components never touch window.history directly.
//
// Only entry points get URLs. A running review session, the hint ladder, the
// editor buffer — none of that belongs in the address bar, so the challenge
// view shares the URL of whatever launched it (the concept page for browse,
// home for a review queue).

export type Route =
  | { kind: "home" }
  | { kind: "privacy" }
  | { kind: "topics" }
  | { kind: "track"; trackId: TrackId }
  | { kind: "concept"; trackId: TrackId; conceptId: string }
  | { kind: "notFound"; path: string };

export const HOME: Route = { kind: "home" };
export const PRIVACY: Route = { kind: "privacy" };
export const TOPICS: Route = { kind: "topics" };

const kebab = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Track slugs come from the display label — /javascript/closures reads the way
// a shared link should, where /js/closures reads like an internal id. The
// short track ids are still accepted on the way in and canonicalised on the
// way out, so a hand-typed /js lands.
const TRACK_SLUG = new Map<TrackId, string>(TRACKS.map((t) => [t.id, kebab(t.label)]));
const SLUG_TO_TRACK = new Map<string, TrackId>();
for (const t of TRACKS) {
  SLUG_TO_TRACK.set(kebab(t.label), t.id);
  SLUG_TO_TRACK.set(t.id, t.id);
}

export function trackSlug(id: TrackId): string {
  return TRACK_SLUG.get(id) ?? id;
}

export function trackFromSlug(slug: string): TrackId | null {
  return SLUG_TO_TRACK.get(slug) ?? null;
}

/** Concept slugs are the content ids: already stable, kebab-case, unique, and
 * the same key persistence and analytics use. Renaming one would orphan a
 * shared link and a memory record together — they change in lockstep or not
 * at all. */
export const conceptSlug = (c: Concept): string => c.id;

function conceptBySlug(trackId: TrackId, slug: string): Concept | undefined {
  return CONCEPTS.find((c) => c.track === trackId && conceptSlug(c) === slug);
}

/** Route for a known concept id, or null when the id isn't in the registry. */
export function conceptRoute(conceptId: string): Route | null {
  const c = CONCEPTS.find((x) => x.id === conceptId);
  return c ? { kind: "concept", trackId: c.track, conceptId: c.id } : null;
}

/**
 * Pathname → Route. Tolerant on the way in: case, trailing or doubled
 * slashes, percent-encoding, track-id aliases, and /index.html all resolve;
 * pathFor() then renders the one canonical spelling. Anything that doesn't
 * resolve is a notFound carrying the original path for display.
 */
export function parsePath(rawPath: string): Route {
  let path = rawPath;
  // defensive: callers pass location.pathname, which has neither, but a query
  // or hash pasted into a test or a log line shouldn't change the answer
  const cut = path.search(/[?#]/);
  if (cut >= 0) path = path.slice(0, cut);
  try {
    path = decodeURIComponent(path);
  } catch {
    /* malformed escape: match the raw text, which will 404 */
  }
  const segs = path.toLowerCase().split("/").filter(Boolean);
  const lost: Route = { kind: "notFound", path: rawPath };

  if (segs.length === 0) return HOME;
  if (segs.length === 1) {
    if (segs[0] === "index.html") return HOME;
    if (segs[0] === "privacy") return PRIVACY;
    if (segs[0] === "topics") return TOPICS;
    const t = trackFromSlug(segs[0]);
    return t ? { kind: "track", trackId: t } : lost;
  }
  if (segs.length === 2) {
    const t = trackFromSlug(segs[0]);
    if (!t) return lost;
    const c = conceptBySlug(t, segs[1]);
    // a slug that exists under a different track is still a 404: every
    // concept has exactly one canonical URL
    return c ? { kind: "concept", trackId: t, conceptId: c.id } : lost;
  }
  return lost;
}

/** Route → canonical pathname. For notFound this echoes the path that failed. */
export function pathFor(route: Route): string {
  switch (route.kind) {
    case "home":
      return "/";
    case "privacy":
      return "/privacy";
    case "topics":
      return "/topics";
    case "track":
      return `/${trackSlug(route.trackId)}`;
    case "concept":
      return `/${trackSlug(route.trackId)}/${route.conceptId}`;
    case "notFound":
      return route.path;
  }
}

/**
 * Where a concept page's in-app back control leads. `origin` is the index page
 * the learner navigated in from, when there was one — a deep link, a fresh
 * tab, or a jump from another concept (the skill map) has none, and then the
 * concept's own track page is the answer. One level up always exists, so the
 * control is never a dead end.
 *
 * A track origin from a DIFFERENT track is discarded for the same reason: the
 * learner reached this concept some other way, and its own track is the honest
 * destination.
 */
export function backRouteFor(current: Route, origin: Route | null): Route {
  if (current.kind !== "concept") return HOME;
  if (origin?.kind === "home") return HOME;
  if (origin?.kind === "track" && origin.trackId === current.trackId) return origin;
  return { kind: "track", trackId: current.trackId };
}

/** How a back control names where it goes. */
export function backLabel(route: Route): string {
  if (route.kind !== "track") return "all concepts";
  const t = TRACKS.find((x) => x.id === route.trackId);
  return t ? t.label : route.trackId;
}

const APP = "CodeRetain";

export function titleFor(route: Route): string {
  switch (route.kind) {
    case "home":
      return APP;
    case "privacy":
      return `Privacy · ${APP}`;
    case "topics":
      return `Topics · ${APP}`;
    case "track": {
      const t = TRACKS.find((x) => x.id === route.trackId);
      return `${t ? t.label : route.trackId} · ${APP}`;
    }
    case "concept": {
      const c = CONCEPTS.find((x) => x.id === route.conceptId);
      return `${c ? c.title : route.conceptId} · ${APP}`;
    }
    case "notFound":
      return `Page not found · ${APP}`;
  }
}

const TRACK_LIST = TRACKS.map((t) => t.label)
  .join(", ")
  .replace(/, ([^,]+)$/, ", and $1");

/** The home page's description, and — by way of scripts/head-lib.ts, which
 * renders this same metaFor into HTML — the one index.html ships with. */
export const HOME_DESCRIPTION =
  "Retention practice for frontend developers who have learned the concepts before: " +
  "short refreshers, real challenges graded by tests in your browser, and review " +
  `variants on a spaced-repetition schedule — ${CONTENT_COUNTS.concepts} concepts and ` +
  `${CONTENT_COUNTS.items} graded items across ${TRACK_LIST}.`;

const PRACTICE_LINE =
  "A short refresher, then challenges graded by tests in your own browser and " +
  "scheduled for review.";

export function descriptionFor(route: Route): string {
  switch (route.kind) {
    case "home":
      return HOME_DESCRIPTION;
    case "privacy":
      return "What CodeRetain stores in your browser, the short list of events it sends, and how to turn those off.";
    case "topics":
      return `Every idea CodeRetain teaches, A to Z: ${topicIndex().length} topics across ${CONCEPTS.length} lessons, each linking to the lessons that cover it. ${PRACTICE_LINE}`;
    case "track": {
      const t = TRACKS.find((x) => x.id === route.trackId);
      const n = CONCEPTS.filter((c) => c.track === route.trackId).length;
      const blurb = t ? `${t.blurb} ` : "";
      return `${blurb}${n} concept${n === 1 ? "" : "s"} on CodeRetain. ${PRACTICE_LINE}`;
    }
    case "concept": {
      const c = CONCEPTS.find((x) => x.id === route.conceptId);
      return c ? `${c.short} ${PRACTICE_LINE}` : HOME_DESCRIPTION;
    }
    case "notFound":
      return "That page isn't part of CodeRetain.";
  }
}

/**
 * The image a shared link unfurls with. One picture for every route: it says
 * what the product is, and the title and description beside it say which page.
 * scripts/share-image.ts renders the file; the size here is what the head
 * declares, and routes.test.ts reads the PNG's own header against it.
 */
export const SHARE_IMAGE = {
  path: "/og.png",
  width: 1200,
  height: 630,
  alt: "CodeRetain: a short refresher, real code graded in your browser, and a review timed for when you'd forget.",
} as const;

/** Everything the document head needs for one route. */
export interface RouteMeta {
  /** the tab title */
  title: string;
  /** og:title — home's tab title is the bare app name, which makes a thin
   * share card, so the shared headline is spelled out */
  shareTitle: string;
  description: string;
  type: "website" | "article";
  /** absolute og:url and canonical, against the origin the app is served from */
  url: string;
  /** absolute og:image; unfurlers do not resolve a relative one */
  image: string;
}

export function metaFor(route: Route, origin: string): RouteMeta {
  return {
    title: titleFor(route),
    shareTitle:
      route.kind === "home"
        ? `${APP} — stop relearning the same frontend concepts`
        : titleFor(route),
    description: descriptionFor(route),
    // lesson pages are the only routes with a body of writing behind them
    type: route.kind === "concept" ? "article" : "website",
    url: origin + pathFor(route),
    image: origin + SHARE_IMAGE.path,
  };
}
