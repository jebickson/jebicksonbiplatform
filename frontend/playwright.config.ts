import { defineConfig, devices } from "@playwright/test";

const external = Boolean(process.env.E2E_EXTERNAL);
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  reporter: "list",
  use: { baseURL: external ? (process.env.E2E_URL || "http://localhost:3000") : "http://localhost:3100",
    trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"],
    ...(process.env.E2E_CHROME ? { launchOptions: { executablePath: process.env.E2E_CHROME } } : {}) } }],
  webServer: external ? undefined : [{
    command: "uv run --project ../backend python ../scripts/start_test_api.py",
    url: "http://127.0.0.1:8100/health", timeout: 90000,
  }, {
    command: "npm run start -- --port 3100",
    url: "http://localhost:3100", timeout: 90000,
    env: { API_URL: "http://127.0.0.1:8100" },
  }],
});
