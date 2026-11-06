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
  // Không dùng lại server đang chạy: link trong thư luôn trỏ về localhost:8050 (site_url), nên E2E cần
  // server của chính nó với biến Supabase; cổng bị chiếm thì báo lỗi thay vì chạy nhầm server khác.
  webServer: { command: "npm run dev", url: "http://localhost:8050", reuseExistingServer: true, timeout: 120_000 },
});
