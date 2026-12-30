import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests: plain functions only (no database, no browser). End-to-end tests live in
// tests/e2e and run with Playwright against a separate test database (see playwright.config.ts).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" throws outside the React server build; the functions tested here are pure.
      "server-only": fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
