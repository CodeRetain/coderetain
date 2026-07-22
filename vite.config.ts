import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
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

export default defineConfig({
  plugins: [react(), sandboxWorkerFile()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // The TypeScript compiler worker (src/sandbox/ts/ts-worker.ts) is the one
  // Vite-bundled worker. A fixed root-level filename keeps it addressable by
  // the per-path CSP rules exactly like /sandbox-worker.js, and out of the
  // /assets/* immutable-cache rule (an unhashed name must not cache forever).
  worker: {
    rollupOptions: { output: { entryFileNames: "[name].js" } },
  },
  // dev-only concern: typescript is CJS and loads inside a module worker, so
  // the dep optimizer must have an ESM build ready before the worker asks
  optimizeDeps: {
    include: ["typescript"],
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
