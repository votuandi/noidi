import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

test.use({ viewport: { width: 375, height: 800 } });
test.setTimeout(90_000);
const slug = "standup-delay-b1";
const heading = (page: Page) => page.getByRole("heading", { name: "Từ vựng trước khi nghe", exact: true });
const player = (page: Page) => page.getByRole("region", { name: "Trình phát bài nghe" });
async function openLesson(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  await loginWithCode(page, email);
  await page.goto(`/lesson/${slug}/learn`);
  await expect(heading(page)).toBeVisible();
  return email;
}
async function savedCount(email: string) {
  return withDb(async db => (await db.query<{ n: number }>("select count(*)::int as n from public.vocab_item v join auth.users u on u.id = v.user_id join public.lesson l on l.id = v.lesson_id where u.email = $1 and l.slug = $2 and v.term = 'finished'", [email, slug])).rows[0].n);
}

test("thẻ đầu, khoảng audio từ và không ghi tiến độ trước khi nghe", async ({ page }) => {
  const progress: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/progress") progress.push(request.url()); });
  await openLesson(page, "vocab-clip");
  await expect(page.getByText("Thẻ 1/6", { exact: true })).toBeVisible();
  await expect(page.getByRole("article").getByRole("paragraph").filter({ hasText: /^finished$/ })).toBeVisible();
  await expect(player(page)).toHaveCount(0);
  const audio = page.locator("audio");
  await page.getByRole("button", { name: "Nghe từ", exact: true }).click();
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime), { intervals: [10] }).toBeGreaterThanOrEqual(0.69);
  expect(await audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeLessThanOrEqual(0.9);
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused), { intervals: [10] }).toBe(false);
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused), { intervals: [20] }).toBe(true);
  expect(await audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeLessThanOrEqual(1.7);
  expect(progress).toEqual([]);
});

test("lưu, đã biết và bỏ lưu qua tải lại", async ({ page }) => {
  const email = await openLesson(page, "vocab-save");
  const response = page.waitForResponse(r => new URL(r.url()).pathname === "/api/vocab" && r.status() === 204);
  await page.getByRole("button", { name: "Lưu vào sổ từ", exact: true }).click();
  await response;
  await expect(page.getByRole("button", { name: "Đã lưu vào sổ", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => savedCount(email)).toBe(1);
  await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await page.getByRole("button", { name: "Xem lại từ vựng", exact: true }).click();
  await expect(page.getByRole("button", { name: "Đã lưu vào sổ", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Đã biết", exact: true }).click();
  await page.goto(`/lesson/${slug}/learn?step=vocab`);
  await page.reload();
  await expect(page.getByRole("button", { name: "Đã biết", exact: true })).toHaveAttribute("aria-pressed", "true");
  const saved = page.getByRole("button", { name: "Đã lưu vào sổ", exact: true });
  await expect(saved).toHaveAttribute("aria-pressed", "true");
  const removed = page.waitForResponse(r => new URL(r.url()).pathname === "/api/vocab" && r.status() === 204);
  await saved.click(); await removed;
  await expect.poll(() => savedCount(email)).toBe(0);
  await expect(page.getByRole("button", { name: "Lưu vào sổ từ", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("đi hết thẻ, bắt đầu nghe và xem lại từ thẻ đầu", async ({ page }) => {
  await openLesson(page, "vocab-start");
  for (let n = 2; n <= 6; n++) {
    await page.getByRole("button", { name: "Tiếp", exact: true }).click();
    await expect(page.getByText(`Thẻ ${n}/6`, { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Bắt đầu nghe", exact: true }).click();
  await expect(player(page)).toBeVisible();
  await expect(page.getByLabel("Phần nghe", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Xem lại từ vựng", exact: true }).click();
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText("Thẻ 1/6", { exact: true })).toBeVisible();
});

test("bỏ qua, tiếp tục khi đã có tiến độ và mở bằng query", async ({ page }) => {
  const email = await openLesson(page, "vocab-skip");
  await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
  await expect(player(page)).toBeVisible();
  await player(page).getByRole("button", { name: "Phát", exact: true }).click();
  await expect.poll(() => withDb(async db => (await db.query<{ n: number }>("select count(*)::int as n from public.lesson_progress p join auth.users u on u.id = p.user_id join public.lesson l on l.id = p.lesson_id where u.email = $1 and l.slug = $2 and p.position_ms > 0", [email, slug])).rows[0].n), { timeout: 12_000, intervals: [500] }).toBe(1);
  await page.reload();
  await expect(player(page)).toBeVisible();
  await expect(heading(page)).toHaveCount(0);
  await page.goto(`/lesson/${slug}/learn?step=vocab`);
  await expect(heading(page)).toBeVisible();
});

test("admin đánh dấu trong preview không gọi API lưu", async ({ page }) => {
  const email = uniqueEmail("vocab-admin");
  await loginWithCode(page, email);
  await withDb(db => db.query("insert into public.admin_user (user_id) select id from auth.users where email = $1", [email]));
  const requests: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/vocab") requests.push(request.url()); });
  try {
    await page.goto(`/admin/lessons/${slug}/preview?source=db`);
    await expect(page.getByText("Xem trước — đánh dấu không được lưu", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Lưu vào sổ từ", exact: true }).click();
    await expect(page.getByRole("button", { name: "Đã lưu vào sổ", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Đã biết", exact: true }).click();
    await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
    await expect(player(page)).toBeVisible();
    expect(requests).toEqual([]);
    expect(await savedCount(email)).toBe(0);
    expect(await page.evaluate(key => localStorage.getItem(key), `noidi.vocab.known.${slug}`)).toBeNull();
  } finally { await withDb(db => db.query("delete from public.admin_user where user_id = (select id from auth.users where email = $1)", [email])); }
});

test("API từ chối từ không có trong payload", async ({ page }) => {
  await openLesson(page, "vocab-invalid");
  const response = await page.request.post("/api/vocab", { data: { slug, version: 1, term: "not-in-lesson", saved: true }, headers: { Origin: new URL(page.url()).origin } });
  expect(response.status()).toBe(404);
});


for (const initiallySaved of [false, true]) {
  for (const succeeds of [false, true]) {
    test(`request lưu tồn tại qua chuyển bước: ban đầu ${initiallySaved}, thành công ${succeeds}`, async ({ page }) => {
      await openLesson(page, `vocab-pending-${initiallySaved}-${succeeds}`);
      const mutations: boolean[] = [];
      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      await page.route("**/api/vocab", async route => {
        mutations.push(route.request().postDataJSON().saved);
        const holdThisRequest = mutations.length === (initiallySaved ? 2 : 1);
        if (holdThisRequest) await held;
        await route.fulfill({ status: holdThisRequest && !succeeds ? 500 : 204 });
      });
      const saveButton = () => page.getByRole("button", { name: /^(Lưu vào sổ từ|Đã lưu vào sổ)$/ });
      try {
        if (initiallySaved) {
          await saveButton().click();
          await expect(saveButton()).toBeEnabled();
          await expect(saveButton()).toHaveAttribute("aria-pressed", "true");
        }
        await saveButton().click();
        await expect.poll(() => mutations.length).toBe(initiallySaved ? 2 : 1);
        await page.getByRole("button", { name: "Bỏ qua", exact: true }).click();
        await page.getByRole("button", { name: "Xem lại từ vựng", exact: true }).click();
        await expect(saveButton()).toHaveAttribute("aria-pressed", String(!initiallySaved));
        await expect(saveButton()).toBeDisabled();
        await expect(saveButton()).toHaveAttribute("aria-busy", "true");
        // Một thao tác ngược trong lúc chờ không được tạo request mới.
        await saveButton().evaluate((button: HTMLButtonElement) => button.click());
        expect(mutations).toEqual(initiallySaved ? [true, false] : [true]);
        release();
        await expect(saveButton()).toBeEnabled();
        const finalSaved = succeeds ? !initiallySaved : initiallySaved;
        await expect(saveButton()).toHaveAttribute("aria-pressed", String(finalSaved));
        if (!succeeds) await expect(page.getByRole("alert").filter({ hasText: "Chưa lưu được. Thử lại." })).toBeVisible();
        // Sau response, thao tác ngược mới được gửi và cập nhật trạng thái.
        await saveButton().click();
        await expect(saveButton()).toBeEnabled();
        await expect(saveButton()).toHaveAttribute("aria-pressed", String(!finalSaved));
        expect(mutations.at(-1)).toBe(!finalSaved);
      } finally { release(); }
    });
  }
}

test("clip dừng khi ẩn tab, khi bấm cùng nút và khi đổi thẻ", async ({ page }) => {
  await openLesson(page, "vocab-audio-lifecycle");
  const audio = page.locator("audio");
  const word = () => page.getByRole("button", { name: "Nghe từ", exact: true });
  const sentence = () => page.getByRole("button", { name: "Nghe cả câu", exact: true });
  const paused = () => audio.evaluate((a: HTMLAudioElement) => a.paused);
  await sentence().click();
  await expect.poll(paused).toBe(false);
  await page.getByRole("button", { name: "Dừng", exact: true }).click();
  await expect.poll(paused).toBe(true);
  await word().click();
  await expect.poll(paused).toBe(false);
  await sentence().click();
  await expect(sentence()).toHaveCount(0);
  await expect(word()).toBeVisible();
  await expect.poll(paused).toBe(false);
  await page.getByRole("button", { name: "Tiếp", exact: true }).click();
  await expect.poll(paused).toBe(true);
  await expect(page.getByText("Thẻ 2/6", { exact: true })).toBeVisible();
  for (const button of [word, sentence]) {
    await button().click();
    await expect.poll(paused).toBe(false);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(paused).toBe(true);
    await expect(page.getByRole("button", { name: "Dừng", exact: true })).toHaveCount(0);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "visibilityState");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(paused).toBe(true);
  }
});

test("timeupdate vẫn chặn biên clip khi rAF bị treo", async ({ page }) => {
  const endMs = await withDb(async db => (await db.query<{ end_ms: number }>("select (c.payload #>> '{segments,0,endMs}')::int as end_ms from public.lesson_content c join public.lesson l on l.id = c.lesson_id and l.version = c.version where l.slug = $1", [slug])).rows[0].end_ms);
  await openLesson(page, "vocab-audio-timeupdate");
  await page.evaluate(() => {
    // Giả lập rAF không chạy như khi tab bị treo; giữ API gốc để phục hồi.
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    document.addEventListener("restore-raf", () => { window.requestAnimationFrame = original; }, { once: true });
  });
  try {
    await page.getByRole("button", { name: "Nghe cả câu", exact: true }).click();
    const audio = page.locator("audio");
    await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
    await audio.evaluate((a: HTMLAudioElement, end) => {
      a.currentTime = (end + 100) / 1000;
      a.dispatchEvent(new Event("timeupdate"));
    }, endMs);
    await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(true);
    await expect(page.getByRole("button", { name: "Dừng", exact: true })).toHaveCount(0);
  } finally { await page.evaluate(() => document.dispatchEvent(new Event("restore-raf"))); }
});
