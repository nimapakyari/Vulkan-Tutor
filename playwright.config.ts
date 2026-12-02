import { defineConfig } from "@playwright/test";
import { browserPath } from "./server/adapters/browser/validatePractice.mjs";

import { demoOrigin as url } from "./tests/demo-origin.mjs";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: url, trace: "retain-on-failure" },
  workers: 1,
  projects: [
    { name: "chromium", use: { browserName: "chromium", launchOptions: { executablePath: browserPath() } } },
    ...(process.env.ANY_TEST_WEBKIT === "1" ? [{ name: "webkit", use: { browserName: "webkit" as const } }] : []),
  ],
  webServer: {
    command: "node tests/serve-demo.mjs", url, reuseExistingServer: false, timeout: 20_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
