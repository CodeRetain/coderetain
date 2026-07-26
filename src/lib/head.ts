import { metaFor, titleFor, type Route } from "../router/routes";

// Per-route document head. CodeRetain is client-rendered, so these tags only
// exist after its JavaScript has run: browsers and JS-executing crawlers see
// the route's own values, while a link unfurler that fetches the HTML and
// stops (Slack, Discord, iMessage, most social cards) sees the static tags in
// index.html for every path, because the host rewrites every path to that one
// file. Prerendering is the only fix for that and is not done here.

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
  // summary, not summary_large_image: there is no share image to point at yet,
  // and claiming one produces a broken card
  setMeta("name", "twitter:card", "summary");
  setMeta("name", "twitter:title", m.shareTitle);
  setMeta("name", "twitter:description", m.description);
  setCanonical(m.url);
}
