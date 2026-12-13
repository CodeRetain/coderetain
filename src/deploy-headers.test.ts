import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

// Two hosts, two files, one policy. vercel.json is what production sends;
// public/_headers is the Cloudflare Pages / Netlify fallback and what
// `vite preview` replays for the Playwright suite (vite.config.ts), so a
// header that exists in only one of them is either missing in production or
// never exercised by e2e. They had drifted apart three ways before this test.

const root = new URL("..", import.meta.url).pathname;

/** The headers a path gets from public/_headers: rules apply in order, later
 * ones layer over earlier ones, `! Name` detaches an inherited header. */
function fromHeadersFile(path: string): Map<string, string> {
  const text = readFileSync(join(root, "public/_headers"), "utf8");
  const out = new Map<string, string>();
  let applies = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      applies = line.endsWith("*") ? path.startsWith(line.slice(0, -1)) : path === line;
      continue;
    }
    if (!applies) continue;
    if (line.startsWith("!")) out.delete(line.slice(1).trim().toLowerCase());
    else {
      const i = line.indexOf(":");
      out.set(line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim());
    }
  }
  return out;
}

/** The headers a path gets from vercel.json, whose sources are regexes in
 * path-to-regexp form; only the two shapes this file uses are understood. */
function fromVercel(path: string): Map<string, string> {
  const cfg = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const out = new Map<string, string>();
  for (const rule of cfg.headers) {
    const re = rule.source.includes(":hash")
      ? new RegExp("^" + rule.source.replace(".", "\\.").replace(":hash", "[^/]+") + "$")
      : new RegExp("^" + rule.source + "$");
    if (!re.test(path)) continue;
    for (const h of rule.headers) out.set(h.key.toLowerCase(), h.value);
  }
  return out;
}

/** CSP directives as a set, so order is not a difference. */
const directives = (csp: string | undefined) =>
  new Set((csp ?? "").split(";").map((d) => d.trim().replace(/\s+/g, " ")));

const PAGE = [
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "permissions-policy",
];

function expectSame(path: string, headers: string[]) {
  const cf = fromHeadersFile(path);
  const vc = fromVercel(path);
  expect(directives(cf.get("content-security-policy"))).toEqual(
    directives(vc.get("content-security-policy")),
  );
  for (const h of headers) expect(cf.get(h), h).toBe(vc.get(h));
}

describe("deploy headers agree between vercel.json and public/_headers", () => {
  for (const path of ["/", "/javascript/closures"]) {
    it(`for the page at ${path}`, () => expectSame(path, PAGE));
  }

  // The harness is the one page the app frames, so its frame headers are the
  // ones that must match. (_headers layers the site-wide Permissions-Policy
  // over it as well; vercel.json doesn't, and stricter is harmless there.)
  it("for the dom harness page", () =>
    expectSame("/dom-harness-abc123.html", [
      "x-content-type-options",
      "x-frame-options",
    ]));
});
