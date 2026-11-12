import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

test.setTimeout(240_000);

test("sinh bài test, sửa, đưa lên bản nháp, xuất bản và đưa lên phiên bản mới", async ({ page }) => {
  test.skip(["NOIDI_ADMIN_PIPELINE", "NOIDI_TTS_FAKE", "NOIDI_LLM_FAKE"].some((key) => process.env[key] !== "1"));
  const email = uniqueEmail("us04-enabled"), slug = `e2e-us04-${Date.now()}`;
  const root = path.resolve(process.cwd(), process.env.NOIDI_CONTENT_DIR?.trim() || "content/lessons");
  const folder = path.resolve(root, slug);
  const stored = path.resolve(process.cwd(), process.env.STORAGE_DIR || ".storage", "lessons", slug);
  const cli = (...args: string[]) => execFileSync("uv", ["--directory", "pipeline", "run", "lesson", ...args, "--root", root],
    { encoding: "utf8", windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } });
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await mkdir(folder, { recursive: true });
    await copyFile(path.resolve("pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml"), path.join(folder, "brief.yaml"));
    const script = JSON.parse(await readFile(path.resolve("pipeline/tests/fixtures/lesson/script-b1-tests.json"), "utf8"));
    script.id = slug;
    await writeFile(path.join(folder, "script.json"), JSON.stringify(script), "utf8");
    cli("approve", slug, "--by", "e2e", "--accept-warnings", "e2e");
    cli("audio", slug, "--provider", "fake");
    cli("audio-approve", slug, "--by", "e2e", "--accept-warnings", "e2e");
    cli("annotate", slug, "--provider", "fake");
    cli("annotate-approve", slug, "--by", "e2e");

    await page.goto(`/admin/lessons/${slug}/tests`);
    await page.getByRole("combobox", { name: "Nhà cung cấp", exact: true }).selectOption("fake");
    await page.getByRole("button", { name: "Sinh bài test", exact: true }).click();
    for (const heading of ["Trắc nghiệm (3–5 câu)", "Điền từ (6–10 chỗ trống)", "Chép chính tả (3–5 câu)", "Đề tóm tắt", "Câu shadowing trọng tâm (5–8 câu)"]) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible({ timeout: 90_000 });
    }
    await expect(page.getByText("Đạt mọi luật — sẵn sàng đưa lên.")).toBeVisible();

    const answers = page.getByRole("textbox", { name: "Đáp án chấp nhận (cách nhau bằng dấu phẩy)" }).first();
    await answers.fill(`${await answers.inputValue()}, alt`);
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã lưu." })).toBeVisible();

    const shadow = page.locator('section[aria-labelledby="tests-shadow"]').getByRole("checkbox");
    const checked = await shadow.evaluateAll((boxes) => boxes.map((b, i) => (b as HTMLInputElement).checked ? i : -1).filter((i) => i >= 0));
    for (const index of checked.slice(4)) await shadow.nth(index).uncheck();
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByText(/Đã chọn 4 câu/).first()).toBeVisible();
    await expect(page.getByText(/lỗi/).first()).toBeVisible({ timeout: 30_000 });
    for (const index of checked.slice(4)) await shadow.nth(index).check();
    await page.getByRole("button", { name: "Lưu thay đổi", exact: true }).click();
    await expect(page.getByText("Đạt mọi luật — sẵn sàng đưa lên.")).toBeVisible({ timeout: 30_000 });

    await page.goto(`/admin/lessons/${slug}/publish`);
    await page.getByRole("button", { name: "Đưa lên bản nháp", exact: true }).click();
    await expect(page.getByText(/Đã đưa lên phiên bản v1/)).toBeVisible({ timeout: 60_000 });
    await page.goto(`/admin/lessons/system/${slug}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Còn 6 mục checklist chưa đánh dấu.", { exact: true })).toBeVisible();
    const checkboxes = page.getByRole("group", { name: "Checklist kiểm duyệt", exact: true }).getByRole("checkbox");
    for (const checkbox of await checkboxes.all()) await checkbox.check();
    await page.getByRole("button", { name: "Lưu checklist", exact: true }).click();
    await expect(page.getByText("Đã lưu checklist.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Xuất bản", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Xuất bản", exact: true }).click();
    await expect(page.locator("span", { hasText: /^Đã xuất bản$/ })).toBeVisible();

    const packaged = JSON.parse(cli("package", slug, "--json", "--no-write").trim().split("\n").at(-1)!);
    await page.goto("about:blank");
    await page.context().clearCookies();
    await loginWithCode(page, uniqueEmail("us04-learner"));
    await page.goto("/library");
    await expect(page.getByText(packaged.lesson.title).first()).toBeVisible();
    await page.goto(`/lesson/${slug}/learn`);
    // Người học mới vào bước Từ vựng trước: thấy từ vựng và bản dịch câu của phiên bản đã xuất bản.
    await expect(page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true })).toBeVisible();
    await expect(page.getByText(packaged.lesson.segments[0].vi, { exact: true }).first()).toBeVisible();

    await page.goto("about:blank");
    await page.context().clearCookies();
    await loginWithCode(page, email);
    await page.goto(`/admin/lessons/${slug}/publish`);
    await page.getByRole("button", { name: "Đưa lên bản nháp", exact: true }).click();
    await expect(page.getByText(/Đã đưa lên phiên bản v2/)).toBeVisible({ timeout: 60_000 });
    const row = await withDb((client) => client.query("select version, published_version, status from public.lesson where slug = $1", [slug]));
    expect(row.rows[0]).toMatchObject({ version: 2, published_version: 1, status: "published" });
  } finally {
    if (path.dirname(folder) !== root || !path.basename(folder).startsWith("e2e-us04-")) throw new Error("Đường dẫn dọn test không hợp lệ");
    try {
      await rm(folder, { recursive: true, force: true });
      await rm(stored, { recursive: true, force: true });
      await withDb((client) => client.query("delete from public.lesson where slug = $1", [slug]));
    } finally { runAdminRole("revoke", email); }
  }
});
