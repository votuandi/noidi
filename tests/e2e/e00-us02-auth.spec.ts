import { expect, test } from "@playwright/test";
import { latestEmail, loginCode, loginLink, loginWithCode, profileCount, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(60_000);

test("chưa đăng nhập vào /settings thì về /login", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL("http://localhost:8050/login?next=%2Fsettings");
});

test("magic link tạo hồ sơ, giữ phiên ít nhất 30 ngày và đăng xuất", async ({ page, context }) => {
  const email = uniqueEmail("link");
  await page.goto("/login?next=/settings");
  await page.getByLabel("Email", { exact: true }).fill(email);
  const after = new Date();
  await page.getByRole("button", { name: "Gửi link đăng nhập", exact: true }).click();
  await expect(page.getByText("Đã gửi thư tới", { exact: false })).toBeVisible();
  const message = await latestEmail(email, after);
  await page.goto(loginLink(message.html));
  await page.getByRole("button", { name: "Xác nhận đăng nhập", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:8050/settings");
  expect(page.url()).not.toMatch(/token_hash|[?&]code=/);
  await expect(page.getByRole("definition")).toHaveText(email);
  expect(await profileCount(email)).toBe(1);
  const sessionCookies = (await context.cookies()).filter((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name));
  expect(sessionCookies.length).toBeGreaterThan(0);
  for (const cookie of sessionCookies) expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 30 * 24 * 3600);
  for (const cookie of sessionCookies) expect(cookie.httpOnly).toBe(true);
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:8050/login");
  await page.goto("/settings");
  await expect(page).toHaveURL("http://localhost:8050/login?next=%2Fsettings");
});

test("GET link hai lần vẫn đăng nhập được", async ({ page, context, request }) => {
  const email = uniqueEmail("scanned-link");
  await page.goto("/login?next=/settings");
  await page.getByLabel("Email", { exact: true }).fill(email);
  const after = new Date();
  await page.getByRole("button", { name: "Gửi link đăng nhập", exact: true }).click();
  await expect(page.getByText("Đã gửi thư tới", { exact: false })).toBeVisible();
  const link = loginLink((await latestEmail(email, after)).html);

  // An isolated request simulates an email scanner without the user's cookies.
  const scan = await request.get(link);
  expect(scan.status()).toBe(200);
  expect(new URL(scan.url()).pathname).toBe("/auth/confirm");
  await page.goto(link);
  await expect(page).toHaveURL(link);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect((await context.cookies()).filter((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name))).toHaveLength(0);
  await page.getByRole("button", { name: "Xác nhận đăng nhập", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:8050/settings");
  expect(page.url()).not.toMatch(/token_hash|[?&]code=/);
  await expect(page.getByRole("definition")).toHaveText(email);
});

test("mã 6 số đăng nhập và next độc hại không chuyển ra ngoài", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("code"), "/login?next=%2F%2Fevil.com");
  await expect(page).toHaveURL("http://localhost:8050/library");
  await expect(page.getByRole("heading", { name: "Thư viện đang được xây" })).toBeVisible();
});

test("mã sai hiện hướng dẫn nhận mã mới", async ({ page }) => {
  const email = uniqueEmail("wrong-code");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  const after = new Date();
  await page.getByRole("button", { name: "Gửi link đăng nhập", exact: true }).click();
  await expect(page.getByText("Đã gửi thư tới", { exact: false })).toBeVisible();
  const actualCode = loginCode((await latestEmail(email, after)).text);
  const wrongCode = actualCode === "000000" ? "000001" : "000000";
  const codeInput = page.getByLabel("Mã 6 số", { exact: true });
  await expect(codeInput).toHaveCSS("font-size", "24px");
  await codeInput.fill(wrongCode);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Mã không đúng hoặc đã hết hạn");
  await page.waitForTimeout(1500); // local Auth rate-limits a second email within ~1 s
  await page.getByRole("button", { name: "Gửi lại thư", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã gửi lại thư.");
  await expect(page.getByText("Mã không đúng hoặc đã hết hạn", { exact: false })).toHaveCount(0);
});

test("link hỏng trở về trang đăng nhập và hiện lỗi rõ ràng", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=khong-hop-le&type=email");
  await page.getByRole("button", { name: "Xác nhận đăng nhập", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:8050/login?error=link");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Link đăng nhập đã dùng hoặc hết hạn");
});

test("cổng admin và menu cập nhật sau khi cấp rồi thu quyền", async ({ page }) => {
  const email = uniqueEmail("admin");
  await loginWithCode(page, email);
  await page.goto("/admin");
  await expect(page).toHaveURL("http://localhost:8050/library?notice=no-admin");
  await expect(page.getByRole("status")).toHaveText("Bạn không có quyền vào trang quản trị.");
  const account = () => page.getByRole("button", { name: `Tài khoản: ${email}`, exact: true });
  await account().click();
  await expect(page.getByRole("navigation", { name: "Tài khoản", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Quản trị", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(account()).toBeFocused();
  runAdminRole("grant", email);
  try {
    await page.goto("/admin");
    await expect(page).toHaveURL("http://localhost:8050/admin/dashboard");
    await expect(page.getByRole("heading", { name: "Tổng quan", exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto("/library");
    await account().click();
    await expect(page.getByRole("link", { name: "Quản trị", exact: true })).toBeVisible();
  } finally {
    runAdminRole("revoke", email);
  }
  await page.goto("/admin");
  await expect(page).toHaveURL("http://localhost:8050/library?notice=no-admin");
  await account().click();
  await expect(page.getByRole("link", { name: "Quản trị", exact: true })).toHaveCount(0);
});

async function googleEnabledLocally(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  const body = (await res.json()) as { external?: { google?: boolean } };
  return body.external?.google === true;
}

test("Google chưa cấu hình thì đề nghị dùng email", async ({ page }) => {
  test.skip(await googleEnabledLocally(), "Google đang bật trong supabase/.env; đăng nhập Google thật kiểm tay");
  await page.goto("/login");
  await page.getByRole("button", { name: "Đăng nhập bằng Google", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Đăng nhập Google chưa được bật");
});
