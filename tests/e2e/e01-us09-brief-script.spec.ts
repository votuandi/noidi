import { expect, test } from "@playwright/test";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(120_000);

test("cờ tắt ẩn thao tác pipeline", async ({ page }) => {
  test.skip(process.env.NOIDI_ADMIN_PIPELINE === "1");
  const email = uniqueEmail("us09-disabled");
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await page.goto("/admin/lessons");
    await expect(page.getByRole("link", { name: "Tạo bài mới", exact: true })).toHaveCount(0);
    await expect(page.getByText("Chỉ chạy được ở máy local.", { exact: true })).toBeVisible();
    await page.goto("/admin/lessons/standup-update-a2/script");
    await expect(page.getByRole("button", { name: "Sinh kịch bản", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sinh lại kịch bản", exact: true })).toHaveCount(0);
  } finally { runAdminRole("revoke", email); }
});

test("tạo brief, sửa, duyệt và sửa lại kịch bản", async ({ page }) => {
  test.skip(process.env.NOIDI_ADMIN_PIPELINE !== "1");
  const email = uniqueEmail("us09-enabled"), slug = `e2e-us09-${Date.now()}`;
  const root = path.resolve(process.cwd(), process.env.NOIDI_CONTENT_DIR?.trim() || "content/lessons");
  const folder = path.resolve(root, slug);
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await page.goto("/admin/lessons/new");
    await page.getByLabel(/^Slug/).fill("standup-update-a2");
    await page.getByLabel(/^Tiêu đề/).fill("Bài thử quản trị");
    await page.getByLabel(/^Chủ đề/).fill("daily-update");
    await page.getByLabel(/^Tình huống/).fill("Two coworkers share their daily progress at a standup.");
    await page.locator('[name="speakers.0.name"]').fill("Priya");
    await page.locator('[name="speakers.1.name"]').fill("Alex");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: "Lưu brief", exact: true }).click();
    const duplicate = page.getByText("Đã có bài với slug này.", { exact: true });
    await expect(duplicate).toBeVisible();
    await expect(page.getByLabel(/^Slug/)).toHaveAttribute("aria-describedby", "slug-error");
    await page.getByLabel(/^Slug/).fill(slug);
    await page.getByRole("button", { name: "Lưu brief", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/lessons/${slug}/script$`));
    await expect(page.getByText(/Chưa có kịch bản\./)).toBeVisible();

    await mkdir(folder, { recursive: true });
    await copyFile(path.resolve("pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml"), path.join(folder, "brief.yaml"));
    const script = JSON.parse(await readFile(path.resolve("pipeline/tests/fixtures/lesson/script-b1-dialogue.json"), "utf8"));
    script.id = slug;
    await writeFile(path.join(folder, "script.json"), JSON.stringify(script), "utf8");
    await page.reload();
    const firstLine = page.locator('textarea[name^="line:"]').first();
    await firstLine.fill(`${await firstLine.inputValue()} Thanks.`);
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByText("Đã lưu. Kiểm tra đã chạy lại.", { exact: true })).toBeVisible();
    const reason = page.getByLabel("Lý do chấp nhận cảnh báo", { exact: true });
    if (await reason.isVisible()) await reason.fill("Chấp nhận cảnh báo trong bài kiểm thử.");
    await page.getByRole("button", { name: "Duyệt kịch bản", exact: true }).click();
    await expect(page.getByText(/^Đã duyệt bởi /)).toBeVisible();
    await firstLine.fill(`${await firstLine.inputValue()} Okay.`);
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByText("Nháp", { exact: true }).first()).toBeVisible();
    await page.goto(`/admin/lessons/${slug}/edit`);
    await page.getByLabel(/^Tiêu đề/).fill("Brief đã sửa");
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByText("Đã lưu brief.", { exact: true })).toBeVisible();
  } finally {
    // Chỉ dọn đúng thư mục bài tạm do test này tạo.
    if (path.dirname(folder) !== root || !path.basename(folder).startsWith("e2e-us09-")) throw new Error("Đường dẫn dọn test không hợp lệ");
    try { await rm(folder, { recursive: true, force: true }); } finally { runAdminRole("revoke", email); }
  }
});
