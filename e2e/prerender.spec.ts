import { test, expect } from "@playwright/test";
import { CONCEPTS, TRACKS } from "../src/content/concepts";
import { HOME, PRIVACY, conceptRoute, metaFor, pathFor } from "../src/router/routes";
import { SITE_ORIGIN, renderHead, staticRoutes } from "../scripts/head-lib";
import { conceptById, takeRefresher } from "./helpers";

// What a link unfurler sees. Slack, Discord and iMessage fetch the HTML and
// stop: no JavaScript, so none of src/lib/head.ts runs and whatever the served
// file says is the card. Every path used to be rewritten to one index.html,
// which meant every shared URL unfurled as the home page.
//
// These use `request`, not `page`, on purpose. A browser would run the app and
// fix the head up, hiding the exact failure this covers.

test("a shared concept URL serves that concept's head, not home's", async ({
  request,
}) => {
  const concept = conceptById("closures");
  const route = conceptRoute(concept.id)!;
  const res = await request.get(pathFor(route));
  expect(res.status()).toBe(200);

  const html = await res.text();
  // the whole generated block, so the served artifact and the generator can't
  // drift apart quietly
  expect(html).toContain(renderHead(route));
  expect(html).toContain(
    `<title>Understanding closures and captured variables · CodeRetain</title>`,
  );
  expect(html).toContain(`content="${SITE_ORIGIN}/javascript/closures"`);
  // the bug, stated directly
  expect(html).not.toContain(metaFor(HOME, SITE_ORIGIN).shareTitle);
});

test("the track and privacy pages carry their own too", async ({ request }) => {
  for (const route of [
    PRIVACY,
    ...TRACKS.map((t) => ({ kind: "track", trackId: t.id }) as const),
  ]) {
    const res = await request.get(pathFor(route));
    expect(res.status(), `${pathFor(route)} should be a real file`).toBe(200);
    expect(await res.text()).toContain(renderHead(route));
  }
});

test("every shareable route is served, and home still holds the root", async ({
  request,
}) => {
  const routes = staticRoutes();
  expect(routes).toHaveLength(3 + TRACKS.length + CONCEPTS.length);
  for (const route of routes) {
    const res = await request.get(pathFor(route));
    expect(res.status(), `${pathFor(route)} should be a real file`).toBe(200);
    expect(await res.text(), pathFor(route)).toContain(renderHead(route));
  }
  expect(await (await request.get("/")).text()).toContain(renderHead(HOME));
});

test("a path that is not a route still falls through to the SPA shell", async ({
  request,
}) => {
  // the host's fallback is unchanged; a prerendered file is an addition to it,
  // not a replacement, and a 404 has to keep reaching the app that renders one
  const res = await request.get("/javascript/not-a-concept");
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('<div id="root"></div>');
  // it is the fallback file, so it carries home's head — the app corrects it
  // on boot, and nothing worth unfurling lives at a 404 anyway
  expect(html).toContain(renderHead(HOME));
});

test("a prerendered path is still under the same CSP as the root", async ({
  request,
}) => {
  // a new file at a new path must not slip out from under the header rules;
  // the /* rule in public/_headers is what covers it
  const root = (await request.get("/")).headers()["content-security-policy"];
  const nested = (await request.get("/javascript/closures")).headers()[
    "content-security-policy"
  ];
  expect(nested).toBe(root);
  expect(nested).toContain("script-src 'self'");
});

test("the app still boots from a prerendered file and renders that lesson", async ({
  page,
}) => {
  const concept = conceptById("closures");
  await page.goto(pathFor(conceptRoute(concept.id)!));
  await takeRefresher(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(concept.lessonTitle);
  // and the client-side head agrees with the one that was served
  await expect(page).toHaveTitle(metaFor(conceptRoute(concept.id)!, SITE_ORIGIN).title);
});
