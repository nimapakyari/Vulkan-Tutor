import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, defineConfig } from "@playwright/test";
import { browserPath } from "../../server/adapters/browser/validatePractice.mjs";

const origin = "http://127.0.0.1:4389";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (existsSync(chromium.executablePath()) ? chromium.executablePath() : browserPath());

export default defineConfig({
  testDir: ".",
  outputDir: "../../.demo-state/e2e/offline-results",
  workers: 1,
  use: { baseURL: origin, browserName: "chromium", launchOptions: { executablePath }, trace: "retain-on-failure" },
  webServer: {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    command: "npm run preview:offline -- --port 4389 --strictPort --bypass-lock",
    url: origin,
    reuseExistingServer: false,
  },
});
