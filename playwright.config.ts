import { defineConfig, devices } from "@playwright/test";

// A port of its own, so a running `npm run dev` on 3000 is never reused by mistake.
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

/**
 * E2E tests run against a production build on the in-memory demo data: no database and no real
 * secrets. The server keeps its in-memory state for the whole run, so tests run one at a time,
 * without retries, and each one undoes what it changes.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `${baseURL}/signin`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      AUTH_DEMO_LOGIN: "true",
      // Only signs E2E session cookies on this throwaway server; not a real secret.
      AUTH_SECRET: "e2e-dummy-secret-not-used-anywhere-else",
      // `next start` outside Vercel: let Auth.js trust the localhost host header.
      AUTH_TRUST_HOST: "true",
      // Empty, so the app picks the in-memory repositories even if a local .env sets them.
      DATABASE_URL: "",
      DIRECT_URL: "",
    },
  },
});
