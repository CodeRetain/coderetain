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

// The dom runtime's harness page. A page has no `new URL(..., import.meta.url)`
// equivalent for Vite to rewrite, so the adapter names it through a build-time
// placeholder (DOM_HARNESS_PATH in src/sandbox/dom/protocol.ts): in dev the
// placeholder resolves to /dom-harness.html served by the middleware below; on
// build it is rewritten to the emitted /dom-harness-<hash>.html in every chunk.
//
// The page script is produced by a nested single-entry build rather than
// emitted into the main graph: runtime.ts and protocol.ts are shared with the
// app, so the main build would split them into chunks the harness imports at
// load — and the harness keeps the workers' single-file discipline (one
// hashed file, everything inside, nothing else to fetch). A build with one
// entry has nothing to share with, so it yields exactly one file; the build
// fails loudly if that ever stops being true. Both files sit at the root so
// the per-path CSP rules can address the family (/dom-harness-*), exactly
// like the workers.
const domHarnessFile = (): Plugin => {
  const PLACEHOLDER = "__CR_DOM_HARNESS_HTML__";
  let command: "build" | "serve" = "build";
  const page = (script: string) =>
    `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8" />\n<title>CodeRetain dom harness</title>\n</head>\n<body>\n<script type="module" src="${script}"></script>\n</body>\n</html>\n`;
  return {
    name: "dom-harness-file",
    config(_config, env) {
      command = env.command as "build" | "serve";
    },
    transform(code) {
      if (command === "serve" && code.includes(PLACEHOLDER))
        return { code: code.replaceAll(PLACEHOLDER, "/dom-harness.html"), map: null };
      return null;
    },
    async generateBundle(_options, bundle) {
      const { build } = await import("vite");
      const out = await build({
        configFile: false,
        logLevel: "warn",
        build: {
          write: false,
          rollupOptions: {
            input: fileURLToPath(
              new URL("./src/sandbox/dom/harness-page.ts", import.meta.url),
            ),
            output: { format: "es", entryFileNames: "dom-harness-[hash].js" },
          },
        },
      });
      const output = (Array.isArray(out) ? out[0] : out) as {
        output: Array<{ type: string; fileName: string; code?: string }>;
      };
      const chunks = output.output.filter((o) => o.type === "chunk");
      if (chunks.length !== 1)
        throw new Error(
          `the dom harness must be one file; its build produced ${chunks.length}: ${chunks.map((c) => c.fileName).join(", ")}`,
        );
      const scriptName = chunks[0].fileName;
      const htmlName = scriptName.replace(/\.js$/, ".html");
      this.emitFile({
        type: "asset",
        fileName: scriptName,
        source: chunks[0].code ?? "",
      });
      this.emitFile({
        type: "asset",
        fileName: htmlName,
        source: page("/" + scriptName),
      });
      for (const item of Object.values(bundle)) {
        if (item.type === "chunk" && item.code.includes(PLACEHOLDER))
          item.code = item.code.replaceAll(PLACEHOLDER, "/" + htmlName);
      }
    },
    configureServer(server) {
      server.middlewares.use("/dom-harness.html", (_req, res) => {
        res.setHeader("Content-Type", "text/html");
        res.end(page("/src/sandbox/dom/harness-page.ts"));
      });
    },
  };
};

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
    domHarnessFile(),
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
