import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import pkg from "./package.json";
import { WORKER_SRC } from "./src/sandbox/worker-src";

// COOP/COEP left for the CDN layer later (see docs/decisions.md). For now a
// plain SPA. The CSP that blocks network access from challenge code is a
// response header set by the host — see vercel.json and docs/SANDBOX.md.

// The sandbox worker must be a real same-origin file, not a Blob URL: blob
// workers inherit the document CSP, which (correctly) bans eval, and grading
// runs on new Function. A file worker carries its own CSP response header, so
// 'unsafe-eval' stays scoped to /sandbox-worker.js alone. WORKER_SRC remains
// the single source of truth; this plugin serves it in dev and emits it on
// build.
const sandboxWorkerFile = (): Plugin => ({
  name: "sandbox-worker-file",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "sandbox-worker.js", source: WORKER_SRC });
  },
  configureServer(server) {
    server.middlewares.use("/sandbox-worker.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript");
      res.end(WORKER_SRC);
    });
  },
});

// `vite preview` serves dist without the host's response headers, so the CSP —
// the boundary the whole sandbox design leans on — would silently vanish from
// local production testing and from the Playwright suite that runs against
// preview. This parses public/_headers (the deployed truth, not a copy) and
// applies it per request: enough of the Cloudflare Pages semantics for that
// file — trailing-* path rules, later rules layering over earlier ones, and
// `! Header-Name` detaching an inherited header.
interface HeaderRule {
  pattern: string;
  lines: Array<{ detach: string } | { name: string; value: string }>;
}

function parseHeaderRules(text: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      rules.push({ pattern: line, lines: [] });
      continue;
    }
    const rule = rules[rules.length - 1];
    if (!rule) continue;
    if (line.startsWith("!")) {
      rule.lines.push({ detach: line.slice(1).trim().toLowerCase() });
    } else {
      const i = line.indexOf(":");
      if (i > 0)
        rule.lines.push({
          name: line.slice(0, i).trim(),
          value: line.slice(i + 1).trim(),
        });
    }
  }
  return rules;
}

const matchesPattern = (pattern: string, path: string): boolean =>
  pattern.endsWith("*") ? path.startsWith(pattern.slice(0, -1)) : path === pattern;

const previewDeployHeaders = (): Plugin => ({
  name: "preview-deploy-headers",
  configurePreviewServer(server) {
    const rules = parseHeaderRules(
      readFileSync(new URL("./public/_headers", import.meta.url), "utf8"),
    );
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? "/").split(/[?#]/)[0];
      const headers = new Map<string, { name: string; value: string }>();
      for (const rule of rules) {
        if (!matchesPattern(rule.pattern, path)) continue;
        for (const l of rule.lines) {
          if ("detach" in l) headers.delete(l.detach);
          else headers.set(l.name.toLowerCase(), l);
        }
      }
      for (const { name, value } of headers.values()) res.setHeader(name, value);
      next();
    });
  },
});

// The prerendered routes (scripts/prerender.ts) are directory indexes:
// dist/javascript/closures/index.html. Cloudflare Pages and Vercel both
// resolve an extensionless URL to one; `vite preview` only does so when the
// request carries a trailing slash, and otherwise hands the path to the SPA
// fallback — which is exactly the file the prerender exists to stop serving.
//
// Same argument as previewDeployHeaders above: without this, the artifact the
// Playwright suite runs against behaves unlike the deployed one in precisely
// the way the feature is about, and the specs would pass on a build that
// unfurls every URL as the home page.
const prerenderedRoutes = (): Plugin => ({
  name: "prerendered-routes",
  configurePreviewServer(server) {
    const dist = fileURLToPath(new URL("./dist", import.meta.url));
    server.middlewares.use((req, _res, next) => {
      const url = req.url ?? "/";
      const [path, rest] = [url.split(/[?#]/)[0], url.slice(url.split(/[?#]/)[0].length)];
      const last = path.slice(path.lastIndexOf("/") + 1);
      if (path !== "/" && !path.endsWith("/") && !last.includes(".")) {
        const index = join(dist, path, "index.html");
        if (existsSync(index)) req.url = `${path}/index.html${rest}`;
      }
      next();
    });
  },
});

// The framework worker must bundle DEVELOPMENT React: act() is compiled out
// of production react-test-renderer and throws the moment a run touches it —
// found in a real browser by e2e/framework-runtimes.spec.ts; node never sees
// it because vitest already resolves the development build. Which is also the
// argument for wanting dev here: selftest calibrates every framework item
// against development semantics, so shipping the worker anything else grades
// learners on a runtime the calibration never ran. Scoped to the worker
// pipeline (worker.plugins) and to these three packages; the app itself stays
// on production React. Costs chunk size on a lazy, immutably-cached file.
const devReactInFwWorker = (): Plugin => ({
  name: "dev-react-in-fw-worker",
  enforce: "pre",
  transform(code, id) {
    if (!/node_modules\/(react|react-test-renderer|scheduler)\//.test(id)) return null;
    if (!code.includes("process.env.NODE_ENV")) return null;
    return { code: code.replaceAll("process.env.NODE_ENV", '"development"'), map: null };
  },
});

// `npm run analyze` only. Writes dist/stats.html so chunk decisions are made
// against a treemap of what actually landed, not a guess.
const bundleStats = (): Plugin[] =>
  process.env.ANALYZE
    ? [
        visualizer({
          filename: "dist/stats.html",
          gzipSize: true,
          brotliSize: true,
        }) as Plugin,
      ]
    : [];

export default defineConfig({
  plugins: [
    react(),
    sandboxWorkerFile(),
    previewDeployHeaders(),
    prerenderedRoutes(),
    ...bundleStats(),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    // posthog-js is reached only through a dynamic import, so it is already
    // out of the initial load; this just stops its chunk being named after
    // the package's own dist/module.js.
    rollupOptions: {
      output: {
        manualChunks: (id) =>
          id.includes("node_modules/posthog-js") ? "posthog" : undefined,
      },
    },
  },
  // The two Vite-bundled workers — the TypeScript compiler
  // (src/sandbox/ts/ts-worker.ts) and the React/Vue framework runtime
  // (src/sandbox/fw/fw-worker.ts). Both stay at the root rather than under
  // /assets/ so the per-path CSP rules can address them exactly like
  // /sandbox-worker.js, and both carry a content hash so they can be cached
  // forever: the compiler is ~4.2 MB, by far the largest thing the app
  // fetches. The host rules match the `/ts-worker-*` and `/fw-worker-*`
  // families (public/_headers, vercel.json) — renaming a pattern means
  // editing both.
  worker: {
    plugins: () => [devReactInFwWorker()],
    rollupOptions: { output: { entryFileNames: "[name]-[hash].js" } },
  },
  // dev-only concern: both are CJS and load inside module workers, so the dep
  // optimizer must have ESM builds ready before those workers ask
  optimizeDeps: {
    include: ["typescript", "react-test-renderer"],
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
