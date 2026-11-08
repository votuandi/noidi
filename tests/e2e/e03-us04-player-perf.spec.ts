import { expect, test } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";

test.skip(!process.env.PERF_BASE_URL, "Cần PERF_BASE_URL trỏ đến production build.");
test.use({ baseURL: process.env.PERF_BASE_URL, viewport: { width: 375, height: 800 } });
test.setTimeout(120_000);
test("trung vị từ bấm Phát đến playing dưới một giây trên 4G", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("player-perf"));
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
    const measurements: number[] = [];
    for (let i = 0; i < 3; i++) {
      await page.goto("/lesson/standup-delay-b1/learn");
      const skip = page.getByRole("button", { name: "Bỏ qua", exact: true });
      await page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true }).or(page.getByRole("region", { name: "Trình phát bài nghe" })).waitFor();
      if (await skip.isVisible()) await skip.click();
      const player = page.getByRole("region", { name: "Trình phát bài nghe" });
      await expect(player).toBeVisible();
      await page.waitForTimeout(1000);
      await player.evaluate(node => {
        const audio = node.querySelector("audio")!;
        const button = node.querySelector<HTMLButtonElement>('button[aria-label="Phát"]')!;
        button.addEventListener("click", () => { audio.dataset.clickAt = String(performance.now()); }, { once: true });
        audio.addEventListener("playing", () => { audio.dataset.elapsed = String(performance.now() - Number(audio.dataset.clickAt)); }, { once: true });
      });
      await player.getByRole("button", { name: "Phát", exact: true }).click();
      await expect.poll(() => player.locator("audio").getAttribute("data-elapsed")).not.toBeNull();
      measurements.push(Number(await player.locator("audio").getAttribute("data-elapsed")));
    }
    console.log("Player 4G (ms):", measurements);
    expect([...measurements].sort((a, b) => a - b)[1]).toBeLessThan(1000);
  } finally { await cdp.detach(); }
});
