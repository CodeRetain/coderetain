import { defineConfig, devices } from "@playwright/test";

// End-to-end suite for the core learning loop. It runs against the PRODUCTION
// build served by `vite preview`, not the dev server, because the sandbox
// design only exists under the deployed CSP: the previewDeployHeaders plugin
// in vite.config.ts replays public/_headers per request, so eval stays scoped
// to /sandbox-worker.js and the TS compiler worker runs under
// `default-src 'none'` exactly as on Cloudflare Pages. A spec pins those
// headers so the suite fails loudly if that replication ever drifts.
//
// Vitest never sees these specs: its include is src/**/*.test.ts and
// everything here lives in e2e/*.spec.ts.

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  // worker cold-start (and the ~4 MB TS compiler worker) get generous room;
  // the TS spec raises its own budget further
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // Always the production artifact: build first, then preview it. Set
    // reuseExistingServer to skip the rebuild by starting `npm run preview`
    // yourself while iterating.
    command:
      "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
