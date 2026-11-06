import { expect, test } from "@playwright/test";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(60_000);

test("người học và khách không đọc được các trang admin", async ({ page, browser }) => {
  await loginWithCode(page, uniqueEmail("admin-denied"));
  for (const path of ["/admin", "/admin/dashboard", "/admin/lessons", "/admin/lessons/standup-update-a2"]) {
    await page.goto(path);
    await expect(page).toHaveURL("http://localhost:8050/library?notice=no-admin");
  }
  const guest = await browser.newContext();
  try {
    const guestPage = await guest.newPage();
    await guestPage.goto("http://localhost:8050/admin/lessons");
    await expect(guestPage).toHaveURL(/^http:\/\/localhost:8050\/login\?next=/);
  } finally { await guest.close(); }
});

test("admin desktop xem dashboard, danh sách và chi tiết bài", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const email = uniqueEmail("admin-desktop");
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await page.goto("/admin");
    await expect(page).toHaveURL("http://localhost:8050/admin/dashboard");
    await expect(page.getByRole("heading", { name: "Tổng quan", exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const nav = page.getByRole("navigation", { name: "Quản trị", exact: true });
    await expect(nav.getByRole("link", { name: "Tổng quan", exact: true })).toHaveAttribute("aria-current", "page");
    const published = page.getByRole("listitem").filter({ has: page.getByText("Đã xuất bản", { exact: true }) });
    await expect(published.getByText("2", { exact: true })).toBeVisible();
    const production = page.locator("section").filter({ has: page.getByRole("heading", { name: "Đang sản xuất", exact: true }) });
    await expect(production.getByText("standup-update-a2", { exact: true })).toBeVisible();
    await nav.getByRole("link", { name: "Bài học", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:8050/admin/lessons");
    const table = page.getByRole("table");
    for (const slug of ["standup-update-a2", "clarify-requirement-b1", "push-back-deadline-b2"]) {
      await expect(table.getByText(slug, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("navigation", { name: "Đường dẫn", exact: true }).getByRole("link", { name: "Quản trị", exact: true })).toHaveAttribute("href", "/admin/dashboard");
    await table.getByRole("row").filter({ has: page.getByText("standup-update-a2", { exact: true }) }).getByRole("link").click();
    await expect(page).toHaveURL("http://localhost:8050/admin/lessons/standup-update-a2");
    await page.goto("/admin/lessons/standup-update-a2/script");
    await expect(page.getByText(/Linh/).first()).toBeVisible();
    await expect(page.getByText(/Good morning everyone\./).first()).toBeVisible();
    await expect(nav.getByRole("link", { name: "Bài học", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Mở menu", exact: true })).toBeHidden();
  } finally { runAdminRole("revoke", email); }
});

test("admin mobile đóng ngăn kéo bằng Esc, nền và link", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const email = uniqueEmail("admin-mobile");
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await page.goto("/admin");
    const open = page.getByRole("button", { name: "Mở menu", exact: true });
    const dialog = page.getByRole("dialog", { name: "Menu quản trị", exact: true });
    await expect(open).toBeVisible();
    await expect(page.locator("aside")).toBeHidden();
    await open.click();
    await expect(dialog).toBeVisible();
    await expect(open).toHaveAttribute("aria-expanded", "true");
    await expect(dialog.getByRole("button", { name: "Đóng menu", exact: true })).toBeFocused();
    await expect(page.locator("html")).toHaveCSS("overflow", "hidden");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await expect(open).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("html")).not.toHaveCSS("overflow", "hidden");
    await open.click();
    await page.mouse.click(360, 300);
    await expect(dialog).toBeHidden();
    await open.click();
    await dialog.getByRole("link", { name: "Bài học", exact: true }).click();
    await expect(page).toHaveURL("http://localhost:8050/admin/lessons");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#admin-main")).toBeFocused();
  } finally { runAdminRole("revoke", email); }
});

test("admin nhận 404 cho slug độc hại hoặc không tồn tại", async ({ page }) => {
  const email = uniqueEmail("admin-slug");
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    for (const path of ["/admin/lessons/..%2F..%2Fpackage.json", "/admin/lessons/khong-ton-tai"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Không tìm thấy bài học", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Về danh sách bài học", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Quản trị", exact: true })).toBeVisible();
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    }
  } finally { runAdminRole("revoke", email); }
});
