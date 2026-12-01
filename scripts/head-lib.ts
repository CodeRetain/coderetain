import { CONCEPTS, TRACKS } from "../src/content/concepts";
import {
  HOME,
  PRIVACY,
  SHARE_IMAGE,
  TOPICS,
  metaFor,
  type Route,
} from "../src/router/routes";

// The document head, rendered as HTML text at build time.
//
// src/lib/head.ts applies the same values to a live document once the app has
// booted. That covers browsers and JS-executing crawlers; it does nothing for
// a link unfurler (Slack, Discord, iMessage) that fetches the HTML and stops
// reading. Those see whatever the served file says, and the host rewrites
// every path to one file — so every shared URL unfurled as the home card.
//
// scripts/prerender.ts writes one file per route with these tags already in
// it. metaFor stays the single source of truth for both paths, which is the
// only reason two renderers of the same head are safe to have.

/** Absolute URLs in og:url and canonical need an origin at build time. */
export const SITE_ORIGIN = (process.env.SITE_ORIGIN ?? "https://coderetain.dev").replace(
  /\/$/,
  "",
);

/** The sentinels in index.html marking the region this module owns. */
export const HEAD_START = "<!-- head:start -->";
export const HEAD_END = "<!-- head:end -->";

/**
 * Every route with a URL a person can share. Reviews, the editor buffer and
 * the hint ladder have no URL by design (src/router/routes.ts), so this is the
 * complete list: home, privacy, the topic index, one page per track, one per
 * concept.
 */
export function staticRoutes(): Route[] {
  return [
    HOME,
    PRIVACY,
    TOPICS,
    ...TRACKS.map((t): Route => ({ kind: "track", trackId: t.id })),
    ...CONCEPTS.map((c): Route => ({
      kind: "concept",
      trackId: c.track,
      conceptId: c.id,
    })),
  ];
}

const attr = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * The managed block, in a fixed order so the committed index.html and a
 * regenerated one compare byte for byte. Indented four spaces to sit inside
 * <head> the way the hand-written file does.
 */
export function renderHead(route: Route, origin: string = SITE_ORIGIN): string {
  const m = metaFor(route, origin);
  const tag = (s: string) => `    ${s}`;
  return [
    tag(HEAD_START),
    tag(`<title>${attr(m.shareTitle)}</title>`),
    tag(`<meta name="description" content="${attr(m.description)}" />`),
    tag(`<link rel="canonical" href="${attr(m.url)}" />`),
    tag(`<meta property="og:site_name" content="CodeRetain" />`),
    tag(`<meta property="og:title" content="${attr(m.shareTitle)}" />`),
    tag(`<meta property="og:description" content="${attr(m.description)}" />`),
    tag(`<meta property="og:url" content="${attr(m.url)}" />`),
    tag(`<meta property="og:type" content="${m.type}" />`),
    // The size is declared so a card can be laid out before the image is
    // fetched; some unfurlers skip an image that does not say. Mirrors
    // src/lib/head.ts.
    tag(`<meta property="og:image" content="${attr(m.image)}" />`),
    tag(`<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`),
    tag(`<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`),
    tag(`<meta property="og:image:alt" content="${attr(SHARE_IMAGE.alt)}" />`),
    tag(`<meta name="twitter:card" content="summary_large_image" />`),
    tag(`<meta name="twitter:title" content="${attr(m.shareTitle)}" />`),
    tag(`<meta name="twitter:description" content="${attr(m.description)}" />`),
    tag(`<meta name="twitter:image" content="${attr(m.image)}" />`),
    tag(`<meta name="twitter:image:alt" content="${attr(SHARE_IMAGE.alt)}" />`),
    `    ${HEAD_END}`,
  ].join("\n");
}

/** The managed region's bounds, indentation included. */
function bounds(html: string): [number, number] {
  const open = html.indexOf(HEAD_START);
  const close = html.indexOf(HEAD_END);
  if (open < 0 || close < 0) {
    throw new Error(`no ${HEAD_START} / ${HEAD_END} sentinels in the document`);
  }
  // back up over the sentinel's own indentation so a replacement doesn't
  // leave the old leading whitespace behind
  return [html.lastIndexOf("\n", open) + 1, close + HEAD_END.length];
}

/** Swap the managed block in an HTML document for another route's. */
export function injectHead(html: string, block: string): string {
  const [open, close] = bounds(html);
  return html.slice(0, open) + block + html.slice(close);
}

/** The block currently in a document, for comparing against a fresh render. */
export function extractHead(html: string): string {
  const [open, close] = bounds(html);
  return html.slice(open, close);
}
