import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

// COOP/COEP left for the CDN layer later (see docs/decisions.md). For now a
// plain SPA; the sandbox worker is a Blob, no cross-origin isolation needed yet.
// The CSP that blocks network access from challenge code is a response header
// set by the host — see vercel.json and docs/SANDBOX.md.
export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
