import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(180_000);

test("tạo chú thích, giữ sửa tay, xem song ngữ và duyệt", async ({ page }) => {
  test.skip(["NOIDI_ADMIN_PIPELINE", "NOIDI_TTS_FAKE", "NOIDI_LLM_FAKE"].some((key) => process.env[key] !== "1"));
  const email = uniqueEmail("us03-enabled"), slug = `e2e-us03-${Date.now()}`;
  const root = path.resolve(process.cwd(), process.env.NOIDI_CONTENT_DIR?.trim() || "content/lessons");
  const folder = path.resolve(root, slug);
  const cli = (...args: string[]) => execFileSync("uv", ["--directory", "pipeline", "run", "lesson", ...args, "--root", root],
    { encoding: "utf8", windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } });
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await mkdir(folder, { recursive: true });
    await copyFile(path.resolve("pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml"), path.join(folder, "brief.yaml"));
    const script = JSON.parse(await readFile(path.resolve("pipeline/tests/fixtures/lesson/script-b1-dialogue.json"), "utf8"));
    script.id = slug;
    // Fixture chỉ có từ trong CMUdict; thêm một tên riêng để mục Cần sửa tay có từ LLM đoán.
    script.lines[0].text = `Priya, ${script.lines[0].text}`;
    await writeFile(path.join(folder, "script.json"), JSON.stringify(script), "utf8");
    cli("approve", slug, "--by", "e2e", "--accept-warnings", "e2e");
    cli("audio", slug, "--provider", "fake");
    cli("audio-approve", slug, "--by", "e2e", "--accept-warnings", "e2e");
    await page.goto(`/admin/lessons/${slug}/captions`);
    await page.getByRole("combobox", { name: "Nhà cung cấp", exact: true }).selectOption("fake");
    await page.getByRole("button", { name: "Tạo chú thích", exact: true }).click();
    const translation = page.getByRole("textbox", { name: "Bản dịch câu s1", exact: true });
    await expect(translation).toHaveValue("Bản dịch s1", { timeout: 90_000 });
    await expect(page.getByRole("heading", { name: "Câu", exact: true })).toBeVisible();
    await expect(translation.locator("xpath=ancestor::li").locator("p.font-mono")).toContainText("/");
    await expect(page.getByText("LLM đoán", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Từ vựng", exact: true })).toBeVisible();
    const edited = "Chào Minh, bạn rảnh một phút không?";
    await translation.fill(edited);
    for (const checkbox of await page.getByRole("checkbox", { name: /^Đã kiểm/ }).all()) await checkbox.check();
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã lưu." })).toBeVisible();
    const previousGeneration = JSON.parse(await readFile(path.join(folder, "annotations.json"), "utf8")).generator.createdAt;
    await page.getByRole("button", { name: "Tạo lại chú thích", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Tạo lại chú thích?", exact: true });
    await expect(dialog).toContainText("Chỗ đã sửa tay được giữ nguyên");
    await dialog.getByRole("button", { name: "Tạo lại", exact: true }).click();
    await expect.poll(async () => JSON.parse(await readFile(path.join(folder, "annotations.json"), "utf8")).generator.createdAt, { timeout: 90_000 }).not.toBe(previousGeneration);
    await expect(translation).toHaveValue(edited, { timeout: 90_000 });
    await expect(page.getByRole("heading", { name: /^Cần sửa tay \(0\)$/ })).toBeVisible();
    await page.getByRole("button", { name: "Xem song ngữ", exact: true }).click();
    await expect(page.locator('span[lang="vi"]').filter({ hasText: edited })).toBeVisible();
    for (const label of ["Đã nghe hết bài ở chế độ Song ngữ", "Bản dịch đúng nghĩa trong ngữ cảnh công việc", "Từ vựng đúng câu và đúng đoạn audio"]) {
      await page.getByRole("checkbox", { name: label, exact: true }).check();
    }
    await page.getByRole("button", { name: "Duyệt chú thích", exact: true }).click();
    await expect(page.getByText(/^Chú thích đã duyệt bởi /)).toBeVisible();
  } finally {
    if (path.dirname(folder) !== root || !path.basename(folder).startsWith("e2e-us03-")) throw new Error("Đường dẫn dọn test không hợp lệ");
    try { await rm(folder, { recursive: true, force: true }); } finally { runAdminRole("revoke", email); }
  }
});
