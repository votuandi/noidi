import type { Locator, Page } from "@playwright/test";
import { withDb } from "./db";

// Thanh tua có step = 100 ms: giá trị không chia hết bị trình duyệt làm tròn và Playwright báo "Malformed value".
// Làm tròn xuống vẫn nằm trong 500 ms cuối nên được tính là đã nghe tới cuối bài.
export async function seekToEnd(scope: Page | Locator): Promise<void> {
  const slider = scope.getByRole("slider", { name: "Vị trí phát" });
  const max = Number(await slider.getAttribute("max"));
  await slider.fill(String(Math.floor(max / 100) * 100));
}

export async function openStep(page: Page, label: string): Promise<void> {
  await page.getByRole("navigation", { name: "Các bước của bài" }).getByRole("button", { name: new RegExp(`^${label}\\b`) }).click();
}

// Ghi tiến độ "đã xong n lượt" bằng quyền owner để vào thẳng lượt n + 1 (chỉ dùng trong e2e).
export async function setListenPasses(email: string, slug: string, listenPasses: 0 | 1 | 2): Promise<void> {
  await withDb(async db => {
    await db.query(
      `insert into public.lesson_progress (user_id, lesson_id, step, position_ms, listen_passes, content_version)
       select u.id, l.id, 'listen', 0, $3, coalesce(l.published_version, l.version) from auth.users u, public.lesson l where u.email = $1 and l.slug = $2
       on conflict (user_id, lesson_id) do update set step = 'listen', position_ms = 0, listen_passes = excluded.listen_passes, content_version = excluded.content_version`,
      [email, slug, listenPasses]);
  });
}
