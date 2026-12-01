import { SHARE_IMAGE, metaFor, titleFor, type Route } from "../router/routes";

// Per-route document head, applied to a live document once the app has
// booted. That covers browsers and JS-executing crawlers.
//
// A link unfurler (Slack, Discord, iMessage, most social cards) fetches the
// HTML and stops, so none of this runs for it. Those are served a file that
// already carries the route's tags: scripts/prerender.ts writes one per
// shareable route at build time, from the same metaFor this reads. The two
// renderers agree because neither of them owns the values.

const SITE_NAME = "CodeRetain";

function setMeta(attr: "name" | "property", key: string, content: string): void {
  const sel = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(sel);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(url: string): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", url);
}

export function applyHead(route: Route): void {
  if (typeof document === "undefined") return;
  document.title = titleFor(route);
  // store tests and any non-DOM host have a document with a title and nothing
  // else; the title is the whole of what applies there
  if (typeof document.head?.querySelector !== "function") return;

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const m = metaFor(route, origin);
  setMeta("name", "description", m.description);
  setMeta("property", "og:site_name", SITE_NAME);
  setMeta("property", "og:title", m.shareTitle);
  setMeta("property", "og:description", m.description);
  setMeta("property", "og:url", m.url);
  setMeta("property", "og:type", m.type);
  setMeta("property", "og:image", m.image);
  setMeta("property", "og:image:width", String(SHARE_IMAGE.width));
  setMeta("property", "og:image:height", String(SHARE_IMAGE.height));
  setMeta("property", "og:image:alt", SHARE_IMAGE.alt);
  setMeta("name", "twitter:card", "summary_large_image");
  setMeta("name", "twitter:title", m.shareTitle);
  setMeta("name", "twitter:description", m.description);
  setMeta("name", "twitter:image", m.image);
  setMeta("name", "twitter:image:alt", SHARE_IMAGE.alt);
  setCanonical(m.url);
}
