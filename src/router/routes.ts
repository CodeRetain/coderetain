import { CONCEPTS, TRACKS } from "../content/concepts";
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
  | { kind: "track"; trackId: TrackId }
  | { kind: "concept"; trackId: TrackId; conceptId: string }
  | { kind: "notFound"; path: string };

export const HOME: Route = { kind: "home" };
export const PRIVACY: Route = { kind: "privacy" };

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
    case "track":
      return `/${trackSlug(route.trackId)}`;
    case "concept":
      return `/${trackSlug(route.trackId)}/${route.conceptId}`;
    case "notFound":
      return route.path;
  }
}

const APP = "CodeRetain";

export function titleFor(route: Route): string {
  switch (route.kind) {
    case "home":
      return APP;
    case "privacy":
      return `Privacy · ${APP}`;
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
