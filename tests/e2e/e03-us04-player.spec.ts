import { expect, test } from "@playwright/test";
import { Pool, type PoolClient } from "pg";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { seekToEnd } from "./helpers/listening";

test.use({ viewport: { width: 375, height: 800 } });
test.setTimeout(90_000);
const slug = "standup-delay-b1";
async function withDb<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try { const db = await pool.connect(); try { return await fn(db); } finally { db.release(); } }
  finally { await pool.end(); }
}
async function setLessonStatus(status: "draft" | "published") {
  await withDb(db => db.query("update public.lesson set status = $1 where slug = $2", [status, slug]));
}
async function runAdminRole(action: "grant" | "revoke", email: string) {
  await withDb(db => action === "grant"
    ? db.query("insert into public.admin_user (user_id) select id from auth.users where email = $1 on conflict do nothing", [email])
    : db.query("delete from public.admin_user where user_id = (select id from auth.users where email = $1)", [email]));
}
async function timings() {
  return withDb(async db => {
    const result = await db.query<{ payload: { segments: { startMs: number; endMs: number }[] } }>("select c.payload from public.lesson_content c join public.lesson l on l.id = c.lesson_id and l.version = c.version where l.slug = $1", [slug]);
    return result.rows[0].payload.segments.filter(s => s.endMs > s.startMs).sort((a, b) => a.startMs - b.startMs);
  });
}

test("điều khiển, phím tắt, vùng chạm và tiếp tục đúng câu", async ({ page }) => {
  const email = uniqueEmail("player");
  await loginWithCode(page, email);
  const segments = await timings();
  await page.goto(`/lesson/${slug}`);
  await page.getByRole("link", { name: "Bắt đầu", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/lesson/${slug}/learn(\\?from=library)?$`));
  await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  // Các điều khiển lặp thuộc lượt nghe chi tiết.
  await seekToEnd(page);
  await page.getByRole("button", { name: "Xong lượt 1", exact: true }).click();
  const questionRadios = page.locator('fieldset').filter({ has: page.locator('legend[lang="en"]') }).getByRole("radio");
  if (await questionRadios.count()) await questionRadios.first().locator("..").click();
  await page.getByRole("radio", { name: "50%", exact: true }).locator("..").click();
  await page.getByRole("button", { name: "Sang lượt 2", exact: true }).click();
  const player = page.getByRole("region", { name: "Trình phát bài nghe" });
  const audio = player.locator("audio");
  await player.getByRole("button", { name: "Phát", exact: true }).click();
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.paused)).toBe(false);
  await player.getByRole("button", { name: "0.75×", exact: true }).click();
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => [node.playbackRate, node.preservesPitch])).toEqual([0.75, true]);
  await page.keyboard.press("s");
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.playbackRate)).toBe(0.9);
  await player.getByRole("button", { name: "Dừng", exact: true }).click();
  await player.getByRole("button", { name: "Câu sau", exact: true }).click();
  await expect(player.getByText(/^Câu 2\//)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(player.getByText(/^Câu 3\//)).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(player.getByText(/^Câu 2\//)).toBeVisible();
  await player.getByRole("button", { name: "Lặp câu", exact: true }).click();
  await expect(player.getByRole("button", { name: "Lặp câu", exact: true })).toHaveAttribute("aria-pressed", "true");
  await player.getByRole("button", { name: "Phát", exact: true }).click();
  await audio.evaluate((node: HTMLAudioElement, endMs) => { node.currentTime = endMs / 1000 - 0.2; }, segments[1].endMs);
  await page.waitForTimeout(600);
  const ms = await audio.evaluate((node: HTMLAudioElement) => node.currentTime * 1000);
  expect(ms).toBeGreaterThanOrEqual(segments[1].startMs);
  expect(ms).toBeLessThan(segments[1].endMs);
  await player.getByRole("button", { name: "Dừng", exact: true }).click();
  // Tua đầu bài để chọn A, rồi chọn B ở câu tiếp theo.
  await player.getByRole("slider", { name: "Vị trí phát" }).fill("0");
  await player.getByRole("button", { name: "Lặp đoạn A–B", exact: true }).click();
  await expect(player.getByRole("button", { name: "Lặp đoạn A–B", exact: true })).toHaveText("Chọn câu B");
  await player.getByRole("button", { name: "Câu sau", exact: true }).click();
  await player.getByRole("button", { name: "Lặp đoạn A–B", exact: true }).click();
  await expect(player.getByRole("button", { name: "Lặp đoạn A–B", exact: true })).toHaveText("A–B: câu 1–2");
  const play = player.getByRole("button", { name: "Phát", exact: true });
  await player.getByRole("slider", { name: "Vị trí phát" }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(play).toBeFocused();
  await audio.evaluate((node: HTMLAudioElement) => { node.dataset.transitions = "0"; for (const event of ["play", "pause"]) node.addEventListener(event, () => { node.dataset.transitions = String(Number(node.dataset.transitions) + 1); }); });
  await page.keyboard.press("Space");
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.paused)).toBe(false);
  await page.waitForTimeout(200);
  expect(await audio.getAttribute("data-transitions")).toBe("1");
  await player.getByRole("button", { name: "Dừng", exact: true }).click();
  for (const button of await player.locator("button").all()) {
    const box = await button.boundingBox(); expect(box?.width).toBeGreaterThanOrEqual(44); expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await player.getByRole("button", { name: "Câu sau", exact: true }).click();
  await expect(player.getByText(/^Câu 3\//)).toBeVisible();
  const position = () => withDb(async db => {
    const rows = await db.query<{ position_ms: number }>("select p.position_ms from public.lesson_progress p join auth.users u on u.id = p.user_id join public.lesson l on l.id = p.lesson_id where u.email = $1 and l.slug = $2", [email, slug]);
    return rows.rows[0]?.position_ms ?? 0;
  });
  await expect.poll(position).toBe(segments[2].startMs);
  expect(segments[2].startMs).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByText("Tiếp tục từ câu 3", { exact: true })).toBeVisible();
  await expect(player.getByText(/^Câu 3\//)).toBeVisible();

  // Space khi focus ở link ngoài trình phát không phát/dừng audio.
  const back = page.getByRole("link", { name: "Giới thiệu bài", exact: true });
  await back.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  expect(await audio.evaluate((node: HTMLAudioElement) => node.paused)).toBe(true);

  // Rời trang bằng link trong app ngay sau khi đổi câu (chưa tới 5 s): unmount phải lưu.
  expect(segments.length).toBeGreaterThanOrEqual(4);
  await player.getByRole("button", { name: "Câu sau", exact: true }).click();
  await expect(player.getByText(/^Câu 4\//)).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(new RegExp(`/lesson/${slug}$`));
  await expect.poll(position).toBe(segments[3].startMs);

  // Đang phát, không thao tác gì: lần lưu định kỳ 5 s ghi vị trí mới.
  await page.goto(`/lesson/${slug}/learn`);
  await player.getByRole("button", { name: "Phát", exact: true }).click();
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.paused)).toBe(false);
  await expect.poll(position, { timeout: 9_000, intervals: [500] }).toBeGreaterThan(segments[3].startMs);
});

test("admin xem bài DB published và draft mà không gửi tiến độ", async ({ page }) => {
  const email = uniqueEmail("player-admin");
  await loginWithCode(page, email);
  await runAdminRole("grant", email);
  const requests: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/progress") requests.push(request.url()); });
  try {
    await page.goto(`/admin/lessons/${slug}/preview`);
    await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
    await expect(page.getByText("Xem như người học · không lưu tiến độ", { exact: false })).toBeVisible();
    const player = page.getByRole("region", { name: "Trình phát bài nghe" });
    await player.getByRole("button", { name: "Phát", exact: true }).click();
    await expect.poll(() => player.locator("audio").evaluate((node: HTMLAudioElement) => node.paused)).toBe(false);
    await page.waitForTimeout(5200);
    await player.getByRole("button", { name: "Câu sau", exact: true }).click();
    await player.getByRole("button", { name: "Dừng", exact: true }).click();
    await page.goto("about:blank");
    expect(requests).toEqual([]);
    await setLessonStatus("draft");
    await page.goto(`/admin/lessons/${slug}/preview?source=db`);
    await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
    await expect(player).toBeVisible();
  } finally { await setLessonStatus("published"); await runAdminRole("revoke", email); }
});

test("người học bị chặn preview; API từ chối Origin sai và bài nháp", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("player-access"));
  await page.goto(`/admin/lessons/${slug}/preview`);
  await expect(page.getByRole("region", { name: "Trình phát bài nghe" })).toHaveCount(0);
  const origin = new URL(page.url()).origin;
  const body = JSON.stringify({ slug, positionMs: 0, version: 1, pass: 1 });
  expect((await page.request.post("/api/progress", { data: body })).status()).toBe(403);
  try {
    await setLessonStatus("draft");
    expect((await page.request.post("/api/progress", { data: body, headers: { Origin: origin } })).status()).toBe(404);
  } finally { await setLessonStatus("published"); }
});
