import { defineConfig } from "@playwright/test";

/**
 * Performance budget (tests/perf). Needs the app built and running at E2E_BASE_URL, with
 * Mailpit, like the end-to-end tests: `pnpm run build && pnpm start`, then
 * `pnpm run test:perf`. One test at a time, so the measurements don't compete for the CPU.
 */
export default defineConfig({
  testDir: "./tests/perf",
  timeout: 300_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
  },
});
