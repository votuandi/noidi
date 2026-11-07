import { expect, test } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { deletePerfLessons, insertPerfLessons } from "./helpers/lessons";

test.skip(!process.env.PERF_BASE_URL, "Cần PERF_BASE_URL trỏ đến production build.");
test.use({ baseURL: process.env.PERF_BASE_URL, viewport: { width: 1280, height: 900 } });
test.setTimeout(120_000);

test("trung vị tải thư viện 100 bài dưới một giây trên 4G", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-perf"));
  const cdp = await page.context().newCDPSession(page);
  try {
    await insertPerfLessons(100);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8,
    });
    const measurements: number[] = [];
    for (let i = 0; i < 3; i++) {
      const start = Date.now();
      await page.goto("/library", { waitUntil: "commit" });
      await expect(page.locator('a[href^="/lesson/"]').first()).toBeVisible();
      measurements.push(Date.now() - start);
    }
    console.log("Thư viện 4G (ms):", measurements);
    const median = [...measurements].sort((a, b) => a - b)[1];
    expect(median).toBeLessThan(1000);
  } finally {
    try { await deletePerfLessons(); }
    finally { await cdp.detach(); }
  }
});
