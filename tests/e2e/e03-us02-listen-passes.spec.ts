import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";
import { seekToEnd } from "./helpers/listening";

test.use({ viewport: { width: 375, height: 800 } });
test.setTimeout(90_000);
const slug = "standup-delay-b1";
async function fixture() {
  return withDb(async db => (await db.query<{ version: number; duration_ms: number; payload: { segments: { startMs: number }[]; tests?: { mcq: { kind: string; question: string; options: string[]; answer: number }[] } } }>("select coalesce(l.published_version,l.version) as version, l.duration_ms, c.payload from public.lesson l join public.lesson_content c on c.lesson_id=l.id and c.version=coalesce(l.published_version,l.version) where l.slug=$1", [slug])).rows[0]);
}
async function passes(email: string) {
  return withDb(async db => (await db.query<{ pass: number; captions_used: boolean; self_rating: number | null }>("select p.pass, p.captions_used, p.self_rating from public.listen_pass p join auth.users u on u.id=p.user_id join public.lesson l on l.id=p.lesson_id where u.email=$1 and l.slug=$2 order by p.pass", [email, slug])).rows);
}
async function progress(email: string) {
  return withDb(async db => (await db.query<{ step: string; listen_passes: number; position_ms: number }>("select p.step, p.listen_passes, p.position_ms from public.lesson_progress p join auth.users u on u.id=p.user_id join public.lesson l on l.id=p.lesson_id where u.email=$1 and l.slug=$2", [email, slug])).rows[0]);
}
async function start(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  await loginWithCode(page, email);
  const response = await page.goto(`/lesson/${slug}/learn`);
  const html = await response!.text();
  expect(html).not.toMatch(/(?:\\?")answer(?:\\?")\s*:/);
  // Người học mới luôn bắt đầu ở bước Từ vựng; chờ nút thay vì đếm (Suspense có thể chưa render).
  await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nắm ý chính", exact: true })).toBeVisible();
  return email;
}
async function finish(page: Page, pass: 1 | 2 | 3, rating?: 50 | 75) {
  await seekToEnd(page);
  await page.getByRole("button", { name: `Xong lượt ${pass}`, exact: true }).click();
  if (pass === 1) {
    const q = (await fixture()).payload.tests?.mcq.find(q => q.kind === "main-idea");
    if (q) {
      await page.getByRole("radio", { name: q.options[q.answer], exact: true }).locator("..").click();
      await expect(page.getByRole("status").filter({ hasText: "Đúng rồi!" })).toBeVisible();
    }
  }
  if (rating !== undefined) await page.getByRole("radio", { name: `${rating}%`, exact: true }).locator("..").click();
  await page.getByRole("button", { name: pass === 3 ? "Sang bài test" : `Sang lượt ${pass + 1}`, exact: true }).click();
  await expect(page.getByRole("heading", { name: pass === 1 ? "Nghe chi tiết" : pass === 2 ? "Kiểm chứng" : "Bài test", exact: true })).toBeVisible();
}

test("ba lượt, phụ đề, tự đánh giá, tiếp tục và bảo vệ vị trí lượt mới", async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("noidi.player.captions.listen-1", "en"); localStorage.setItem("noidi.player.captions.listen-3", "en"); });
  const email = await start(page, "passes-all");
  const nav = page.getByRole("navigation", { name: "Các bước của bài" });
  for (const name of ["Từ vựng", "Nghe 1", "Nghe 2", "Nghe 3", "Bài test", "Shadowing", "Tổng kết"]) await expect(nav.getByRole("listitem").filter({ hasText: new RegExp(`^${name}`) })).toHaveCount(1);
  await expect(nav.getByText("Sắp có", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Nghe một mạch, không phụ đề. Đừng cố hiểu từng từ — chỉ cần nắm cuộc trò chuyện nói về chuyện gì.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Xong lượt 1", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Lặp câu", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Phụ đề: Tắt", exact: true }).click();
  await expect(page.getByText("Bạn đã bật phụ đề ở lượt này — không sao, app sẽ ghi lại để theo dõi.", { exact: true })).toBeVisible();
  await finish(page, 1, 50);
  await expect.poll(() => passes(email)).toEqual([{ pass: 1, captions_used: true, self_rating: 50 }]);
  await expect(page.getByRole("button", { name: "Phụ đề: Tiếng Anh", exact: true })).toBeVisible();
  await expect(page.getByText("Bật phụ đề, dừng lại và lặp những câu chưa nghe ra. Đây là lúc gỡ từng chỗ khó.", { exact: true })).toBeVisible();
  const { version, payload } = await fixture();
  const headers = { Origin: new URL(page.url()).origin };
  const invalid = await page.request.post("/api/listen-pass", { headers, data: { action: "complete", slug, version, pass: 3, captionsUsed: false, answer: null, rating: 75 } });
  expect(invalid.status()).toBe(409); expect(await passes(email)).toHaveLength(1);
  await page.getByRole("button", { name: "Câu sau", exact: true }).click();
  const saved = page.waitForResponse(r => new URL(r.url()).pathname === "/api/progress" && r.status() === 204);
  await page.getByRole("button", { name: "Câu sau", exact: true }).click(); await saved;
  await expect.poll(async () => (await progress(email)).position_ms).toBe(payload.segments[2].startMs);
  await page.reload();
  await expect(nav.getByRole("button", { name: /Nghe 2/ })).toHaveAttribute("aria-current", "step");
  await expect(page.getByText("Tiếp tục từ câu 3", { exact: true })).toBeVisible();
  // Một flush lượt 1 tới trễ và nghe lại lượt cũ đều không được đổi vị trí lượt 2.
  expect((await page.request.post("/api/progress", { headers, data: { slug, version, positionMs: 0, pass: 1 } })).status()).toBe(204);
  expect((await progress(email)).position_ms).toBe(payload.segments[2].startMs);
  await nav.getByRole("button", { name: /Nghe 1/ }).click();
  await expect(page.getByText("Bạn đã xong lượt này. Nghe lại thoải mái — tiến độ không đổi.", { exact: true })).toBeVisible();
  await page.getByRole("slider", { name: "Vị trí phát" }).fill("0");
  await page.getByRole("button", { name: "Về lượt đang nghe", exact: true }).click();
  expect((await progress(email)).position_ms).toBe(payload.segments[2].startMs);
  await finish(page, 2);
  await expect(page.getByRole("button", { name: "Phụ đề: Tắt", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lặp câu", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lặp đoạn A–B", exact: true })).toHaveCount(0);
  await expect(page.getByText("Tắt phụ đề và nghe lại liền một mạch. Xem lần này bạn hiểu thêm được bao nhiêu.", { exact: true })).toBeVisible();
  await seekToEnd(page);
  await page.getByRole("button", { name: "Xong lượt 3", exact: true }).click();
  await expect(page.getByText("Sau lượt 1 bạn chọn 50%.", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(5);
  await page.getByRole("radio", { name: "75%", exact: true }).locator("..").click();
  await page.getByRole("button", { name: "Sang bài test", exact: true }).click();
  await expect(page.getByText("Bài test sắp có. Tiến độ nghe của bạn đã được lưu.", { exact: true })).toBeVisible();
  await expect.poll(() => passes(email)).toEqual([{ pass: 1, captions_used: true, self_rating: 50 }, { pass: 2, captions_used: false, self_rating: null }, { pass: 3, captions_used: false, self_rating: 75 }]);
  expect(await progress(email)).toMatchObject({ step: "test", listen_passes: 3, position_ms: 0 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Bài test", exact: true })).toBeVisible();
});

test("nhảy bài test sau lượt 1", async ({ page }) => {
  const email = await start(page, "passes-skip");
  const { version } = await fixture();
  expect((await page.request.post("/api/listen-pass", { headers: { Origin: new URL(page.url()).origin }, data: { action: "skip-to-test", slug, version } })).status()).toBe(409);
  await finish(page, 1, 50);
  await page.getByRole("button", { name: "Bài dễ? Làm bài test luôn", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bài test", exact: true })).toBeVisible();
  expect(await progress(email)).toMatchObject({ step: "test", listen_passes: 1 });
});

test("admin xem đủ bước không ghi và dashboard đếm lượt 7 ngày", async ({ page }) => {
  // Tạo lượt thật trước khi cấp admin để có số đếm chắc chắn.
  const email = await start(page, "passes-admin");
  await finish(page, 1, 50);
  await withDb(db => db.query("insert into public.admin_user (user_id) select id from auth.users where email=$1", [email]));
  const requests: string[] = [];
  try {
    await page.goto("/admin/dashboard");
    const count = page.locator("li").filter({ has: page.getByText("Lượt nghe hoàn thành (7 ngày)", { exact: true }) });
    await expect(count).toBeVisible();
    expect(Number(await count.locator("p").last().textContent())).toBeGreaterThanOrEqual(1);
    await page.goto(`/admin/lessons/${slug}/preview?source=db`);
    page.on("request", request => { if (["/api/listen-pass", "/api/progress"].includes(new URL(request.url()).pathname)) requests.push(request.url()); });
    await expect(page.getByText("Xem trước — không ghi tiến độ", { exact: true })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Các bước của bài" });
    for (const name of ["Tổng kết", "Bài test", "Shadowing", "Nghe 3", "Nghe 2", "Nghe 1", "Từ vựng"]) await nav.getByRole("button", { name: new RegExp(name) }).click();
    await nav.getByRole("button", { name: /Nghe 1/ }).click();
    await finish(page, 1, 50); await finish(page, 2); await finish(page, 3, 75);
    await page.goto("about:blank");
    expect(requests).toEqual([]);
    expect(await passes(email)).toHaveLength(1);
  } finally { await withDb(db => db.query("delete from public.admin_user where user_id=(select id from auth.users where email=$1)", [email])); }
});
