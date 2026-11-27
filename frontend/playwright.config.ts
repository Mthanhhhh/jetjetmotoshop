import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180000,
  expect: { timeout: 15000 },
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.E2E_REPORT || "../.cache/playwright-results.json",
      },
    ],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:5178",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  outputDir: "../.cache/phase8-playwright",
});
