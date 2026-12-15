import { defineConfig } from "@playwright/test";
import { E2E_PORT, e2eDatabaseUrl } from "./e2e/database";

/** Run `npm run build` once, then `npm run e2e`. It uses its own database, never the real one. */
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `npx next start -p ${E2E_PORT}`,
    url: `http://localhost:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      AUTH_SECRET: process.env.AUTH_SECRET || "e2e-only-secret-never-use-for-real-data-0123456789",
      DEMO_MODE: "false",
    },
  },
});
