import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { openStep } from "./helpers/listening";
import { shadowingCopy as copy } from "../../src/content/shadowing";
import { STORAGE_KEY } from "../../src/features/shadowing/mic-check";

test.use({ viewport: { width: 375, height: 800 }, launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } });
test.setTimeout(90_000);
const slug = "standup-delay-b1";
const labels = /^(Tốt|Ồn|Nhỏ quá|Đang dùng loa)$/;
declare global {
  interface Window { __gum: MediaStreamConstraints[]; __streams: MediaStream[] }
}
const region = (page: Page) => page.getByRole("region", { name: "Shadowing", exact: true });
async function openLesson(page: Page) {
  await loginWithCode(page, uniqueEmail("mic-check"));
  await page.goto(`/lesson/${slug}/learn`);
  await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await openStep(page, "Shadowing");
}
async function complete(page: Page) {
  await region(page).getByRole("button", { name: copy.start, exact: true }).click();
  await expect(region(page).getByText(labels)).toBeVisible({ timeout: 14_999 });
  // Nút bấm biến mất khi đổi pha: focus phải ở tiêu đề panel, không rơi về body.
  await expect(region(page).getByRole("heading", { name: copy.panelTitle, exact: true })).toBeFocused();
}
async function runAdminRole(action: "grant" | "revoke", email: string) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(action === "grant"
      ? "insert into public.admin_user (user_id) select id from auth.users where email = $1 on conflict do nothing"
      : "delete from public.admin_user where user_id = (select id from auth.users where email = $1)", [email]);
  } finally { await pool.end(); }
}

test("kiểm tra xong dưới 15 giây, xin micro có khử vang/khử ồn, tắt micro sau khi xong, nhớ trong phiên", async ({ page }) => {
  await page.addInitScript(() => {
    const media = navigator.mediaDevices;
    const original = media.getUserMedia.bind(media);
    window.__gum = []; window.__streams = [];
    media.getUserMedia = async constraints => {
      window.__gum.push(constraints ?? {});
      const stream = await original(constraints);
      window.__streams.push(stream);
      return stream;
    };
  });
  await openLesson(page);
  const at = Date.now();
  await complete(page);
  expect(Date.now() - at).toBeLessThan(15_000);
  expect(await page.evaluate(() => window.__gum[0].audio)).toMatchObject({ echoCancellation: true, noiseSuppression: true });
  expect(await page.evaluate(() => window.__streams.length)).toBe(2);
  expect(await page.evaluate(() => window.__streams.every(s => s.getTracks().every(t => t.readyState === "ended")))).toBe(true);
  await page.reload();
  await page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true }).waitFor();
  if (await page.getByRole("button", { name: "Bỏ qua", exact: true }).isVisible()) await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await openStep(page, "Shadowing");
  await expect(region(page).getByText(labels)).toBeVisible();
  await expect(region(page).getByRole("button", { name: copy.recheck, exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__gum)).toEqual([]);
});

test("đổi thiết bị thì yêu cầu kiểm tra lại", async ({ page }) => {
  await openLesson(page); await complete(page);
  await page.evaluate(() => {
    const media = navigator.mediaDevices;
    const original = media.enumerateDevices.bind(media);
    media.enumerateDevices = async () => [...await original(), { kind: "audioinput", deviceId: "e2e-headset", groupId: "", label: "E2E headset", toJSON: () => ({}) } as MediaDeviceInfo];
    media.dispatchEvent(new Event("devicechange"));
  });
  await expect(region(page).getByText(copy.stale)).toBeVisible();
});

test("đang dùng loa thì khóa shadow đồng thời, Nghe – nhắc lại vẫn mở", async ({ page }) => {
  await openLesson(page); await complete(page);
  await page.evaluate(key => {
    const saved = JSON.parse(sessionStorage.getItem(key)!);
    saved.result.label = "speaker"; saved.result.issues = ["speaker"];
    sessionStorage.setItem(key, JSON.stringify(saved));
  }, STORAGE_KEY);
  await page.reload();
  await page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true }).waitFor();
  if (await page.getByRole("button", { name: "Bỏ qua", exact: true }).isVisible()) await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await openStep(page, "Shadowing");
  await expect(region(page).getByText(copy.labels.speaker, { exact: true })).toBeVisible();
  for (const mode of ["shadowText", "shadowBlind", "shadowFull"] as const) {
    const item = region(page).getByRole("listitem").filter({ has: page.getByText(copy.modes[mode].title, { exact: true }) });
    await expect(item.getByText(copy.locked, { exact: true })).toBeVisible();
  }
  const repeat = region(page).getByRole("listitem").filter({ has: page.getByText(copy.modes.repeat.title, { exact: true }) });
  await expect(repeat.getByText(copy.soon, { exact: true })).toBeVisible();
  await expect(repeat).not.toContainText("Khóa");
});

async function rejectMicrophone(page: Page, name: string) {
  await page.addInitScript(errorName => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("denied", errorName); };
  }, name);
  await openLesson(page);
  await region(page).getByRole("button", { name: copy.start, exact: true }).click();
}
test("từ chối quyền thì hiện hướng dẫn Chrome và Safari", async ({ page }) => {
  await rejectMicrophone(page, "NotAllowedError");
  await expect(region(page).getByText(copy.denied, { exact: true })).toBeVisible();
  for (const guide of copy.guides) await expect(region(page).getByText(guide.browser, { exact: true })).toBeVisible();
  await expect(region(page).getByRole("button", { name: copy.retry, exact: true })).toBeVisible();
});
test("không có micro thì báo rõ", async ({ page }) => {
  await rejectMicrophone(page, "NotFoundError");
  await expect(region(page).getByText(copy.noDevice, { exact: true })).toBeVisible();
});
test("admin xem trước có bước kiểm tra micro", async ({ page }) => {
  const email = uniqueEmail("mic-admin");
  await loginWithCode(page, email);
  try {
    await runAdminRole("grant", email);
    await page.goto(`/admin/lessons/${slug}/preview`);
    await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
    await openStep(page, "Shadowing");
    await expect(region(page).getByRole("button", { name: copy.start, exact: true })).toBeVisible();
  } finally { await runAdminRole("revoke", email); }
});
