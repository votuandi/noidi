import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: { baseURL: "http://localhost:8050", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  // Link trong thư luôn trỏ về localhost:8050 (site_url): dùng lại dev server đang chạy ở cổng này
  // (phải nạp cùng .env.local), không có thì tự khởi động.
  webServer: { command: "npm run dev", url: "http://localhost:8050", reuseExistingServer: true, timeout: 120_000 },
});
