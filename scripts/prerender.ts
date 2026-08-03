// Writes one HTML file per shareable route, each carrying its own head.
//
// Runs as `postbuild`, so it operates on the built dist/index.html — hashed
// asset URLs and all — rather than on the source template. Every copy is the
// same single-page app; only the head differs. Nothing is server-rendered:
// the body is still the empty shell React mounts into, because the app's
// state lives in localStorage and a prerendered body would be a picture of
// somebody else's progress.
//
// The host's SPA fallback (public/_redirects, vercel.json) is unchanged and
// still catches everything else. Both hosts check the filesystem before the
// rewrite, so these files win for the paths they cover.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pathFor } from "../src/router/routes";
import { SITE_ORIGIN, injectHead, renderHead, staticRoutes } from "./head-lib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const template = readFileSync(join(dist, "index.html"), "utf8");

const routes = staticRoutes();
for (const route of routes) {
  const path = pathFor(route);
  const html = injectHead(template, renderHead(route, SITE_ORIGIN));
  // "/" is dist/index.html itself; every other path gets a directory index,
  // which is what both hosts resolve an extensionless URL to
  const file = path === "/" ? join(dist, "index.html") : join(dist, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

console.log(`prerender: ${routes.length} routes against ${SITE_ORIGIN}`);
