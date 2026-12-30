import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/*
 * End-to-end tests: sign-up, email confirmation, login, password reset, checkout and account
 * deletion, in a real browser against a real (separate) database.
 *
 *   E2E_MONGODB_URI=mongodb://localhost:27017 npm run test:e2e
 *
 * The tests use their own database (drillsim_e2e), which is emptied before each run, and read
 * emails from a file instead of sending them. Stop `npm run dev` first: two dev servers can't
 * share the .next folder.
 */

const uri = process.env.E2E_MONGODB_URI;
if (!uri) {
  throw new Error("Set E2E_MONGODB_URI to a MongoDB you can wipe (e.g. a local mongod). The e2e tests never use MONGODB_URI.");
}

const PORT = Number(process.env.E2E_PORT || 3920);
export const OUTBOX = path.join(__dirname, "test-results", "outbox.jsonl");
export const E2E_DB = "drillsim_e2e";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.E2E_CHROME ? { launchOptions: { executablePath: process.env.E2E_CHROME } } : {}),
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      MONGODB_URI: uri,
      MONGODB_DB: E2E_DB,
      EMAIL_OUTBOX_FILE: OUTBOX,
      // Email is read from the outbox, so a configured Resend key must not send real mail.
      RESEND_API_KEY: "",
      APP_URL: `http://localhost:${PORT}`,
      PAYWALL_ENABLED: "true",
      DEV_COUNTRY: "GB",
      SESSION_SECRET: process.env.E2E_SESSION_SECRET || "e2e-only-session-secret-not-for-real-use-0123456789",
    },
  },
});
