import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// COOP/COEP left for the CDN layer later (see docs/decisions.md). For now a
// plain SPA; the sandbox worker is a Blob, no cross-origin isolation needed yet.
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
