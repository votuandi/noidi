import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(90_000);

const SCREENS_DIR = path.join(process.cwd(), "docs/work/E02-US03/screens");

test("người học vào /today, bắt đầu bài, học dở hiện Học tiếp và admin thấy KPI 7 ngày", async ({ page }) => {
  mkdirSync(SCREENS_DIR, { recursive: true });
  const consoleErrors: string[] = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("DeprecationWarning:")) {
      consoleErrors.push(msg.text());
    }
  });

  const email = uniqueEmail("today");
  await loginWithCode(page, email, "/login");

  // 1. Sau đăng nhập vào /today
  await expect(page).toHaveURL("http://localhost:8050/today");
  await expect(page.getByRole("heading", { level: 1, name: "Hôm nay", exact: true })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Tiến độ phút học hôm nay" })).toBeVisible();
  await expect(page.getByText("Từ cần ôn", { exact: true })).toBeVisible();

  const startLink = page.getByRole("link", { name: "Bắt đầu", exact: true }).first();
  await expect(startLink).toBeVisible();
  const startHref = await startLink.getAttribute("href");
  expect(startHref).toMatch(/^\/lesson\/[a-z0-9-]+\/learn\?from=today$/);
  const slug = startHref!.replace(/^\/lesson\//, "").replace(/\/learn\?from=today$/, "");

  // Chụp UI /today ở 375 / 768 / 1280 px và kiểm tra không tràn ngang
  for (const width of [375, 768, 1280] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow, `overflow at ${width}px on /today`).toBe(false);
    await page.screenshot({ path: path.join(SCREENS_DIR, `today-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // 2. Bấm Bắt đầu -> ghi nhận nguồn phiên học từ /today
  const sessionResponsePromise = page.waitForResponse(
    (res) => res.url().includes("/api/lesson-session") && res.request().method() === "POST",
  );
  await startLink.click();
  await expect(page).toHaveURL(new RegExp(`/lesson/${slug}/learn\\?from=today$`));
  const sessionResponse = await sessionResponsePromise;
  expect(sessionResponse.status()).toBe(204);

  // 3. Lưu tiến độ học dở cho bài này rồi quay lại /today -> thẻ chính là "Học tiếp"
  const progressStatus = await page.evaluate(async (lessonSlug) => {
    const res = await fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: lessonSlug, version: 1, pass: 1, positionMs: 1000 }),
    });
    return res.status;
  }, slug);
  expect(progressStatus).toBe(204);

  await page.goto("/today");
  await expect(page.getByText("Đang học dở", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Học tiếp", exact: true })).toBeVisible();

  // 4. Cấp quyền admin và kiểm tra ô KPI "Phiên bắt đầu từ Hôm nay (7 ngày)"
  runAdminRole("grant", email);
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Phiên bắt đầu từ Hôm nay (7 ngày)", { exact: true })).toBeVisible();

  for (const width of [375, 768, 1280] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow, `overflow at ${width}px on /admin/dashboard`).toBe(false);
    await page.screenshot({ path: path.join(SCREENS_DIR, `admin-dashboard-${width}.png`), fullPage: true });
  }

  expect(consoleErrors).toEqual([]);
});
