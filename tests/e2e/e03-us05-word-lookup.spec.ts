import { expect, test, type Page } from "@playwright/test";
import { loginWithCode, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";
import { setListenPasses } from "./helpers/listening";

test.use({ viewport: { width: 375, height: 800 } });
test.setTimeout(90_000);

const slug = "standup-delay-b1";
const player = (page: Page) => page.getByRole("region", { name: "Trình phát bài nghe" });
const lookupDialog = (page: Page) => page.getByRole("dialog", { name: "Tra nghĩa từ" });

async function openPass2(page: Page, tag: string) {
  const email = uniqueEmail(tag);
  await loginWithCode(page, email);
  await setListenPasses(email, slug, 1);
  await page.goto(`/lesson/${slug}/learn`);
  await expect(player(page)).toBeVisible();
  await expect(player(page).getByRole("button", { name: "Phụ đề: Tiếng Anh", exact: true })).toBeVisible();
  return email;
}

test("chạm từ đã duyệt tạm dừng audio, hiện nhãn Đã duyệt và đóng phát tiếp từ đầu câu", async ({ page }) => {
  await openPass2(page, "lookup-approved");
  const audio = player(page).locator("audio");

  // Phát audio trước khi chạm từ
  await player(page).getByRole("button", { name: "Phát", exact: true }).click();
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);

  // Chạm từ "finished" (có trong vocab duyệt của câu 1)
  const wordBtn = player(page).locator('[data-caption-row="0"] button[data-word-index]').filter({ hasText: /^finished$/i }).first();
  await wordBtn.click();

  // Audio tạm dừng ngay và hiện thẻ tra nghĩa Đã duyệt
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(true);
  await expect(lookupDialog(page)).toBeVisible();
  await expect(lookupDialog(page).getByText("Đã duyệt", { exact: true })).toBeVisible();

  // Bấm Đóng → thẻ đóng và audio phát tiếp từ đầu câu 1
  await lookupDialog(page).getByRole("button", { name: "Đóng thẻ tra từ", exact: true }).click();
  await expect(lookupDialog(page)).toHaveCount(0);
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
});

test("chạm từ ngoài vocab hiện Tự động, lưu vào sổ từ với đủ snapshot khoảng audio câu trong DB", async ({ page }) => {
  const email = await openPass2(page, "lookup-save");

  // Chạm từ "Yesterday" (từ đầu tiên câu 1, không có trong vocab duyệt)
  const wordBtn = player(page).locator('[data-caption-row="0"] button[data-word-index="0"]');
  await wordBtn.click();

  await expect(lookupDialog(page)).toBeVisible();
  await expect(lookupDialog(page).getByText("Tự động", { exact: true })).toBeVisible();

  const saveBtn = lookupDialog(page).getByRole("button", { name: "Lưu", exact: true });
  await expect(saveBtn).toBeVisible();
  const saveRes = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/vocab" && r.status() === 204);
  await saveBtn.click();
  await saveRes;

  await expect(lookupDialog(page).getByRole("button", { name: "Đã lưu", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Kiểm tra trực tiếp DB có đủ cột snapshot khớp khoảng thời gian audio của toàn câu 1
  const [row, seg] = await withDb(async (db) => {
    const saved = (
      await db.query<{
        term: string;
        context_text: string | null;
        start_ms: number | null;
        end_ms: number | null;
        meaning_source: string | null;
      }>(
        `select v.term, v.context_text, v.start_ms, v.end_ms, v.meaning_source
         from public.vocab_item v
         join auth.users u on u.id = v.user_id
         join public.lesson l on l.id = v.lesson_id
         where u.email = $1 and l.slug = $2 and lower(v.term) = 'yesterday'`,
        [email, slug],
      )
    ).rows[0];
    const sentence = (
      await db.query<{ start_ms: number; end_ms: number }>(
        `select (c.payload #>> '{segments,0,startMs}')::int as start_ms,
                (c.payload #>> '{segments,0,endMs}')::int as end_ms
         from public.lesson_content c
         join public.lesson l on l.id = c.lesson_id and coalesce(l.published_version, l.version) = c.version
         where l.slug = $1`,
        [slug],
      )
    ).rows[0];
    return [saved, sentence] as const;
  });

  expect(row).toBeDefined();
  expect(row.context_text).toBeTruthy();
  expect(row.start_ms).toBe(seg.start_ms);
  expect(row.end_ms).toBe(seg.end_ms);
  expect(row.meaning_source).toMatch(/^auto_(dict|ai)$/);
});

test("chọn cụm nhiều từ bằng chạm giữ (pointer) và bằng bàn phím (Shift+ArrowRight + Enter)", async ({ page }) => {
  await openPass2(page, "lookup-phrase");

  // 1. Pointer long-press trên từ 0 rồi chạm từ 1 trong câu 1
  const word0 = player(page).locator('[data-caption-row="0"] button[data-word-index="0"]');
  const word1 = player(page).locator('[data-caption-row="0"] button[data-word-index="1"]');
  await word0.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box0 = await word0.boundingBox();
  expect(box0).not.toBeNull();
  await page.mouse.move(box0!.x + box0!.width / 2, box0!.y + box0!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(420);
  await page.mouse.up();
  await word1.click();

  await expect(lookupDialog(page)).toBeVisible();
  await expect(lookupDialog(page).getByText("AI theo ngữ cảnh", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lookupDialog(page)).toHaveCount(0);

  // 2. Bàn phím: focus từ 0, Shift+ArrowRight mở rộng tới từ 1, Enter để tra
  await word0.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Enter");
  await expect(lookupDialog(page)).toBeVisible();
  await expect(lookupDialog(page).getByText("AI theo ngữ cảnh", { exact: true })).toBeVisible();
});

test("race A → B: phản hồi A đến sau không đè B; đóng khi đang tải không tự mở lại", async ({ page }) => {
  await openPass2(page, "lookup-race");

  let releaseA!: () => void;
  const holdA = new Promise<void>((resolve) => {
    releaseA = resolve;
  });
  let releaseC!: () => void;
  const holdC = new Promise<void>((resolve) => {
    releaseC = resolve;
  });
  let count = 0;

  await page.route("**/api/vocab/lookup", async (route) => {
    count += 1;
    const reqNum = count;
    const body = route.request().postDataJSON() as { fromWord: number };
    if (reqNum === 1) {
      await holdA;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          term: "SLOW_A",
          termKey: "slow_a",
          ipa: "/a/",
          meaningVi: "Nghĩa chậm A",
          meaningSource: "auto_dict",
          saved: false,
          wordStartMs: 0,
          wordEndMs: 500,
          sentenceStartMs: 0,
          sentenceEndMs: 2000,
          contextText: "Slow A",
        }),
      });
      return;
    }
    if (reqNum === 3) {
      await holdC;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          term: "SLOW_C",
          termKey: "slow_c",
          ipa: "/c/",
          meaningVi: "Nghĩa chậm C",
          meaningSource: "auto_dict",
          saved: false,
          wordStartMs: 1000,
          wordEndMs: 1500,
          sentenceStartMs: 0,
          sentenceEndMs: 2000,
          contextText: "Slow C",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        term: `FAST_B_${body.fromWord}`,
        termKey: `fast_b_${body.fromWord}`,
        ipa: "/b/",
        meaningVi: "Nghĩa nhanh B",
        meaningSource: "auto_dict",
        saved: false,
        wordStartMs: 500,
        wordEndMs: 900,
        sentenceStartMs: 0,
        sentenceEndMs: 2000,
        contextText: "Fast B",
      }),
    });
  });

  try {
    // 1. Race A → B
    await player(page).locator('[data-caption-row="0"] button[data-word-index="0"]').click();
    await expect(lookupDialog(page).getByText("Đang tra nghĩa…", { exact: true })).toBeVisible();

    await player(page).locator('[data-caption-row="0"] button[data-word-index="1"]').click();
    await expect(lookupDialog(page).getByText("Nghĩa nhanh B", { exact: true })).toBeVisible();

    releaseA();
    await page.waitForTimeout(150);
    await expect(lookupDialog(page).getByText("Nghĩa nhanh B", { exact: true })).toBeVisible();
    await expect(lookupDialog(page).getByText("Nghĩa chậm A")).toHaveCount(0);

    // 2. Đóng thẻ khi đang loading → nhả phản hồi trễ không được tự mở lại
    await player(page).locator('[data-caption-row="0"] button[data-word-index="2"]').click();
    await expect(lookupDialog(page).getByText("Đang tra nghĩa…", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(lookupDialog(page)).toHaveCount(0);

    releaseC();
    await page.waitForTimeout(150);
    await expect(lookupDialog(page)).toHaveCount(0);
    await expect(page.getByText("Nghĩa chậm C")).toHaveCount(0);
  } finally {
    releaseA();
    releaseC();
  }
});

test("admin xem tab Chú thích thấy cột số lần tra cho vocab và bảng từ ngoài danh sách, không lộ danh tính", async ({ page }) => {
  const learnerEmail = await openPass2(page, "lookup-admin-learner");

  // Người học tra 1 từ ngoài vocab ("Yesterday")
  await player(page).locator('[data-caption-row="0"] button[data-word-index="0"]').click();
  await expect(lookupDialog(page).getByText("Tự động", { exact: true })).toBeVisible();

  const adminEmail = uniqueEmail("lookup-admin");
  await page.context().clearCookies();
  await loginWithCode(page, adminEmail);
  await withDb((db) =>
    db.query("insert into public.admin_user (user_id) select id from auth.users where email = $1", [adminEmail]),
  );

  try {
    await page.goto(`/admin/lessons/${slug}/captions`);
    const heading = page.getByRole("heading", { name: "Từ ngoài danh sách được tra nhiều", exact: true });
    await expect(heading).toBeVisible();
    await expect(page.getByText(/Số lần người học tra/).first()).toBeVisible();

    const outsideSection = heading.locator("..");
    const yesterdayRow = outsideSection.locator("tbody tr").filter({ hasText: /yesterday/i }).first();
    await expect(yesterdayRow).toBeVisible();
    const countText = await yesterdayRow.locator("td").last().innerText();
    expect(Number(countText.trim())).toBeGreaterThanOrEqual(1);

    await expect(page.getByText(learnerEmail)).toHaveCount(0);
  } finally {
    await withDb((db) =>
      db.query("delete from public.admin_user where user_id = (select id from auth.users where email = $1)", [adminEmail]),
    );
  }
});
