import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";

test.setTimeout(180_000);

test("chọn giọng, nghe thử, tạo và duyệt audio", async ({ page, browser }) => {
  test.skip(process.env.NOIDI_ADMIN_PIPELINE !== "1" || process.env.NOIDI_TTS_FAKE !== "1");
  const email = uniqueEmail("us02-enabled"), slug = `e2e-us02-${Date.now()}`;
  const root = path.resolve(process.cwd(), process.env.NOIDI_CONTENT_DIR?.trim() || "content/lessons");
  const folder = path.resolve(root, slug), base = `/admin/lessons/${slug}/audio`;
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await mkdir(folder, { recursive: true });
    await copyFile(path.resolve("pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml"), path.join(folder, "brief.yaml"));
    const script = JSON.parse(await readFile(path.resolve("pipeline/tests/fixtures/lesson/script-b1-dialogue.json"), "utf8"));
    script.id = slug;
    await writeFile(path.join(folder, "script.json"), JSON.stringify(script), "utf8");
    execFileSync("uv", ["--directory", "pipeline", "run", "lesson", "approve", slug, "--by", "e2e", "--accept-warnings", "e2e", "--root", root],
      { encoding: "utf8", windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } });
    await page.goto(base);
    // Nhãn bọc <select>: getByLabel exact cộng cả chữ của <option> nên không khớp; tìm theo tên accessible.
    await page.getByRole("combobox", { name: "Nhà cung cấp TTS", exact: true }).selectOption("fake");
    await page.locator('[name="voice:A"]').selectOption("en-IN-PrabhatNeural");
    await page.getByRole("button", { name: "Nghe thử giọng của Priya", exact: true }).click();
    await expect(page.locator("fieldset").filter({ hasText: "Priya" }).locator("audio")).toBeVisible();
    await page.getByLabel("Nghỉ giữa lượt nói (ms)", { exact: true }).fill("600");
    await page.getByRole("button", { name: "Tạo audio", exact: true }).click();
    await expect(page.getByText("Đang tạo audio…", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Báo cáo audio", exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText("Thời lượng", { exact: true })).toBeVisible();
    const player = page.locator('audio[src*="/file/audio.m4a"]');
    const src = await player.getAttribute("src");
    expect(src).toBeTruthy();
    const full = await page.request.get(src!);
    expect(full.status()).toBe(200); expect(full.headers()["content-type"]).toBe("audio/mp4");
    const partial = await page.request.get(src!, { headers: { Range: "bytes=0-99" } });
    expect(partial.status()).toBe(206); expect(partial.headers()["content-length"]).toBe("100");
    expect((await page.request.get(`${base}/file/..%2Fscript.json`)).status()).toBe(404);
    const anonymous = await browser.newContext();
    try {
      const response = await anonymous.request.get(new URL(src!, page.url()).href, { maxRedirects: 0 });
      // proxy.ts chuyển hướng /admin/* khi chưa đăng nhập (307) trước khi tới route; route tự trả 404. Không bao giờ được trả audio.
      expect([307, 404]).toContain(response.status());
      expect(response.headers()["content-type"] ?? "").not.toMatch(/^audio\//);
    } finally { await anonymous.close(); }
    for (const label of ["Nghe hết bài: không đọc sai, không vấp", "Giọng đúng người nói", "Tốc độ và khoảng nghỉ nghe tự nhiên"]) {
      await page.getByRole("checkbox", { name: label, exact: true }).check();
    }
    const reason = page.getByLabel("Lý do chấp nhận cảnh báo", { exact: true });
    if (await reason.isVisible()) await reason.fill("Đã nghe và chấp nhận cảnh báo trong bài kiểm thử.");
    await page.getByRole("button", { name: "Duyệt audio", exact: true }).click();
    await expect(page.getByText(/^Audio đã duyệt bởi /)).toBeVisible();
    await page.getByRole("button", { name: "Tạo lại audio", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Tạo lại audio?", exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Hủy", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const changed = JSON.parse(await readFile(path.join(folder, "script.json"), "utf8"));
    changed.lines[0].text += " Thanks.";
    await writeFile(path.join(folder, "script.json"), JSON.stringify(changed), "utf8");
    await page.reload();
    await expect(page.getByText(/Kịch bản đã đổi sau khi tạo audio|Duyệt kịch bản trước khi tạo audio/).first()).toBeVisible();
  } finally {
    if (path.dirname(folder) !== root || !path.basename(folder).startsWith("e2e-us02-")) throw new Error("Đường dẫn dọn test không hợp lệ");
    try { await rm(folder, { recursive: true, force: true }); } finally { runAdminRole("revoke", email); }
  }
});

test("cờ tắt ẩn nút tạo audio", async ({ page }) => {
  test.skip(process.env.NOIDI_ADMIN_PIPELINE === "1");
  const email = uniqueEmail("us02-disabled");
  await loginWithCode(page, email);
  runAdminRole("grant", email);
  try {
    await page.goto("/admin/lessons/standup-update-a2/audio");
    await expect(page.getByRole("button", { name: "Tạo audio", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tạo lại audio", exact: true })).toHaveCount(0);
  } finally { runAdminRole("revoke", email); }
});
