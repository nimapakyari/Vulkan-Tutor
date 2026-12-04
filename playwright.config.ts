import { existsSync } from "node:fs";
import { chromium, defineConfig } from "@playwright/test";
import { browserPath } from "./server/adapters/browser/validatePractice.mjs";

import { demoOrigin as url } from "./tests/demo-origin.mjs";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync(chromium.executablePath()) ? chromium.executablePath() : browserPath());

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".demo-state/e2e/results",
  use: { baseURL: url, trace: "retain-on-failure" },
  workers: 1,
  projects: [
    { name: "chromium", use: { browserName: "chromium", launchOptions: { executablePath } } },
    ...(process.env.ANY_TEST_WEBKIT === "1" ? [{ name: "webkit", use: { browserName: "webkit" as const } }] : []),
  ],
  webServer: {
    command: "node tests/serve-demo.mjs", url, reuseExistingServer: false, timeout: 20_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
