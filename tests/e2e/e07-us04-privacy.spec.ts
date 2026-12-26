import { createHash, randomBytes } from "node:crypto";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { privacyCopy } from "../../src/content/privacy";
import { SESSION_COOKIE, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

// Cần STORAGE_DRIVER=local và cùng STORAGE_DIR với server đang chạy.
const copy = privacyCopy.settings;
const recordings = path.resolve(process.env.STORAGE_DIR || ".storage", "recordings");

async function login(context: BrowserContext, baseURL: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const id = await withDb(async (db) => {
    const { rows } = await db.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [uniqueEmail("privacy")]);
    await db.query("insert into auth.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')",
      [rows[0].id, createHash("sha256").update(token).digest("hex")]);
    return rows[0].id;
  });
  await context.addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL }]);
  return id;
}

async function addRecording(userId: string, name: string): Promise<string> {
  const file = path.join(recordings, userId, name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, "RIFF");
  await withDb((db) => db.query(
    `insert into public.speech_attempt (user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at, overall)
     select $1::uuid, id, 's1', 'repeat', $2, now() + interval '30 days', 80 from public.lesson where slug = 'standup-delay-b1'`,
    [userId, `${userId}/${name}`]));
  return file;
}

const exists = (file: string) => access(file).then(() => true, () => false);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("đổi thời hạn, xóa bản ghi và quay lại thẻ vẫn thấy dữ liệu mới", async ({ page, context, baseURL }) => {
  const userId = await login(context, baseURL!);
  const first = await addRecording(userId, "one.wav");
  await page.goto("/settings");
  await expect(page.getByText(copy.recordingsCount(1), { exact: true })).toBeVisible();

  await page.getByRole("radio", { name: "90 ngày", exact: true }).check();
  await button(page, copy.save).click();
  await expect(page.getByText(copy.saved, { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "90 ngày", exact: true })).toBeChecked();
  const profile = await withDb(async (db) =>
    (await db.query("select recording_retention_days, recording_consent_at from public.profile where user_id = $1", [userId])).rows[0]);
  expect(profile.recording_retention_days).toBe(90);
  expect(profile.recording_consent_at).not.toBeNull();

  await button(page, copy.deleteAll).click();
  await button(page, copy.cancel).click();
  expect(await exists(first)).toBe(true);
  await button(page, copy.deleteAll).click();
  await button(page, copy.deleteAllYes).click();
  await expect(page.getByText(copy.deletedAll, { exact: true })).toBeVisible();
  await expect(page.getByText(copy.recordingsEmpty, { exact: true })).toBeVisible();
  await expect(button(page, copy.deleteAll)).toBeDisabled();
  expect(await exists(first)).toBe(false);

  // Rời trang khi form xóa tài khoản đang mở; trong lúc đó có bản ghi mới và thời hạn đổi ở nơi khác.
  await button(page, copy.deleteAccount).click();
  await page.getByLabel(copy.confirmLabel).fill("xoa tai khoan");
  await page.getByRole("link", { name: privacyCopy.readPolicy, exact: true }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await addRecording(userId, "two.wav");
  await withDb((db) => db.query("update public.profile set recording_retention_days = 7 where user_id = $1", [userId]));
  await page.goBack();
  await expect(page.getByText(copy.recordingsCount(1), { exact: true })).toBeVisible();
  await expect(button(page, copy.deleteAll)).toBeEnabled();
  await expect(page.getByRole("radio", { name: "7 ngày", exact: true })).toBeChecked();
  await expect(page.getByLabel(copy.confirmLabel)).toBeHidden();
  await expect(button(page, copy.deleteAccount)).toBeVisible();
});

test("xóa tài khoản cần gõ đúng chuỗi, xóa cả file và đăng xuất", async ({ page, context, baseURL }) => {
  const userId = await login(context, baseURL!);
  const file = await addRecording(userId, "one.wav");
  await page.goto("/settings");
  await button(page, copy.deleteAccount).click();
  await expect(button(page, copy.confirmYes)).toBeDisabled();
  await page.getByLabel(copy.confirmLabel).fill("xóa");
  await expect(button(page, copy.confirmYes)).toBeDisabled();
  await page.getByLabel(copy.confirmLabel).fill("XÓA TÀI KHOẢN");
  await button(page, copy.confirmYes).click();
  await expect(page).toHaveURL(/\/login\?deleted=1$/);
  expect(await exists(file)).toBe(false);
  expect(await withDb(async (db) => (await db.query("select 1 from auth.users where id = $1", [userId])).rowCount)).toBe(0);
  expect((await context.cookies()).some((cookie) => cookie.name === SESSION_COOKIE)).toBe(false);
});
