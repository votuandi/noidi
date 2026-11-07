import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, runAdminRole, uniqueEmail } from "./helpers/auth";
import { setLearnerProgress, setLessonStatus } from "./helpers/lessons";

test.setTimeout(90_000);
test.use({ viewport: { width: 1280, height: 900 } });

const standup = "Báo trễ tiến độ trong daily standup";
const repeat = "Xin nhắc lại khi nghe không rõ trong cuộc gọi";
const standupSituation = "Báo trong daily standup rằng phần kiểm thử chậm hai ngày và nhờ đồng nghiệp hỗ trợ.";
const repeatSituation = "Nhờ nhắc lại khi nghe không rõ ngày phát hành trong cuộc gọi và xác nhận việc cần làm.";
const cards = (page: Page) => page.locator('a[href^="/lesson/"]');
const chip = (page: Page, group: string, name: string) => page.getByRole("group", { name: group, exact: true }).getByRole("button", { name, exact: true });

async function chooseFilters(page: Page) {
  await chip(page, "Trình độ", "B1").click();
  await expect(page).toHaveURL(/cefr=B1/);
  await chip(page, "Giọng", "Mỹ").click();
  await expect(page.getByText("2 bài", { exact: true })).toBeVisible();
  await chip(page, "Thời lượng", "Dưới 1 phút").click();
  await chip(page, "Chủ đề", "Họp").click();
  await expect(page.getByText("1 bài", { exact: true })).toBeVisible();
}
test("người học mới thấy đủ thông tin và lọc kết hợp bốn nhóm", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-filters"));
  await page.goto("/library");
  await expect(cards(page)).toHaveCount(2);
  for (const [title, situation] of [[standup, standupSituation], [repeat, repeatSituation]]) {
    const card = cards(page).filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    await expect(card.getByText(situation, { exact: true })).toBeVisible();
    await expect(card.getByText("B1", { exact: true })).toBeVisible();
    await expect(card.getByText("Chưa học", { exact: true })).toBeVisible();
  }
  await expect(page.getByText("2 bài", { exact: true })).toBeVisible();
  await chooseFilters(page);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).getByRole("heading", { name: standup, exact: true })).toBeVisible();
});
test("nhớ lọc, ưu tiên URL và xóa lọc", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-storage"));
  await page.goto("/library");
  await chooseFilters(page);
  await page.goto("/library");
  await expect(page).toHaveURL(/\/library\?topic=meetings&cefr=B1&accent=en-US&duration=short$/);
  await expect(cards(page)).toHaveCount(1);
  await page.goto("/library?cefr=B2");
  await expect(page.getByRole("heading", { name: "Chưa có bài khớp bộ lọc", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/library\?cefr=B2$/);
  await page.getByRole("button", { name: "Xóa lọc", exact: true }).last().click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(cards(page)).toHaveCount(2);
  await page.goto("/library");
  await expect(cards(page)).toHaveCount(2);
  await expect(page).toHaveURL(/\/library$/);
});
test("giới thiệu bài, nghe thử và bài không tồn tại", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-intro"));
  await page.goto("/library");
  await cards(page).filter({ has: page.getByRole("heading", { name: standup, exact: true }) }).click();
  await expect(page).toHaveURL(/\/lesson\/standup-delay-b1$/);
  await expect(page.getByRole("button", { name: /Bắt đầu/ })).toBeDisabled();
  await page.getByRole("button", { name: "Nghe thử 10 giây", exact: true }).click();
  await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(false);
  await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.paused), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBe(0);
  await page.goto("/lesson/khong-co");
  await expect(page.getByRole("heading", { name: "Không tìm thấy bài", exact: true })).toBeVisible();
});
test("admin cũng chỉ thấy bài published trong thư viện và có liên kết từ admin", async ({ page }) => {
  const email = uniqueEmail("library-admin");
  await loginWithCode(page, email);
  try {
    runAdminRole("grant", email);
    await setLessonStatus("repeat-on-call-b1", "archived");
    await page.goto("/library");
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByRole("heading", { name: repeat, exact: true })).toHaveCount(0);
    await page.goto("/lesson/repeat-on-call-b1");
    await expect(page.getByRole("heading", { name: "Không tìm thấy bài", exact: true })).toBeVisible();
    await setLessonStatus("repeat-on-call-b1", "published");
    await page.goto("/library");
    await expect(cards(page)).toHaveCount(2);
    await page.goto("/admin/lessons/system/standup-delay-b1");
    await expect(page.getByRole("link", { name: "Xem trong Thư viện", exact: true })).toHaveAttribute("href", "/lesson/standup-delay-b1");
  } finally {
    try { await setLessonStatus("repeat-on-call-b1", "published"); }
    finally { runAdminRole("revoke", email); }
  }
});
test("chưa có bài nào thì không hiện bộ lọc", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-empty"));
  try {
    await setLessonStatus("standup-delay-b1", "archived");
    await setLessonStatus("repeat-on-call-b1", "archived");
    await page.goto("/library");
    await expect(page.getByRole("heading", { name: "Chưa có bài nào", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Bộ lọc", exact: true })).toHaveCount(0);
  } finally {
    await Promise.all([setLessonStatus("standup-delay-b1", "published"), setLessonStatus("repeat-on-call-b1", "published")]);
  }
});
test("audio lỗi có thông báo", async ({ page }) => {
  await loginWithCode(page, uniqueEmail("library-audio-error"));
  await page.route("**/storage/v1/object/public/lessons/**", route => route.abort());
  await page.goto("/lesson/standup-delay-b1");
  await page.getByRole("button", { name: "Nghe thử 10 giây", exact: true }).click();
  await expect(page.getByText("Không phát được bản nghe thử. Thử lại sau.", { exact: true })).toBeVisible();
  await page.unroute("**/storage/v1/object/public/lessons/**");
  await page.getByRole("button", { name: "Nghe thử 10 giây", exact: true }).click();
  await expect.poll(() => page.locator("audio").evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(false);
});
test("thẻ hiện đang học và đã xong kèm điểm cao nhất", async ({ page }) => {
  const email = uniqueEmail("library-progress");
  await loginWithCode(page, email);
  await setLearnerProgress(email, "standup-delay-b1", { completed: true, scores: [72.4, 88.6] });
  await setLearnerProgress(email, "repeat-on-call-b1", { completed: false });
  await page.goto("/library");
  const card = (title: string) => cards(page).filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(card(standup)).toContainText("Đã xong");
  await expect(card(standup)).toContainText("89 điểm");
  await expect(card(repeat)).toContainText("Đang học");
});
