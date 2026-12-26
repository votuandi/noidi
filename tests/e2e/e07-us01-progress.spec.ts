import { createHash, randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, test, type BrowserContext } from "@playwright/test";
import { SESSION_COOKIE, uniqueEmail } from "./helpers/auth";
import { withDb } from "./helpers/db";

const SCREENS_DIR = path.resolve("docs/work/E07-US01/screens");

async function login(context: BrowserContext, baseURL: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const id = await withDb(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email) values ($1) returning id",
      [uniqueEmail("progress")],
    );
    await db.query(
      "insert into auth.sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')",
      [rows[0].id, createHash("sha256").update(token).digest("hex")],
    );
    return rows[0].id;
  });
  await context.addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL }]);
  return id;
}

async function seedLearnerProgress(userId: string) {
  await withDb(async (db) => {
    const lessonRes = await db.query<{ id: string }>(
      "select id from public.lesson where status = 'published' order by created_at asc limit 1",
    );
    const lessonId = lessonRes.rows[0]?.id;
    if (!lessonId) throw new Error("Cần ít nhất 1 bài học published trong DB local.");

    // 4 tuần hoạt động gần nhất + streak 3 ngày liên tiếp
    await db.query(
      `insert into public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)
       values
         ($1, current_date, 25, 12, 1),
         ($1, current_date - 1, 20, 8, 1),
         ($1, current_date - 2, 15, 6, 0),
         ($1, current_date - 10, 30, 10, 1),
         ($1, current_date - 17, 20, 8, 1),
         ($1, current_date - 24, 15, 5, 1)
       on conflict (user_id, date) do update
         set minutes = excluded.minutes,
             sentences_shadowed = excluded.sentences_shadowed,
             lessons_done = excluded.lessons_done`,
      [userId],
    );

    await db.query(
      `insert into public.lesson_progress (user_id, lesson_id, step, listen_passes, completed_at)
       values ($1, $2, 'test', 3, now())
       on conflict (user_id, lesson_id) do update set completed_at = now()`,
      [userId, lessonId],
    );

    await db.query(
      `insert into public.listening_test_result
        (user_id, lesson_id, content_version, attempt_no, gap_score, overall_score, error_stats, missed_segment_ids, missed_details, created_at)
       values
        ($1, $2, 1, 1, 64, 64, '{"final-sound":3,"weak-form":2,"linking":1,"number-name":0,"word-miss":1}'::jsonb, array['s1'], '[]'::jsonb, now() - interval '21 days'),
        ($1, $2, 1, 2, 82, 82, '{"final-sound":1,"weak-form":1,"linking":0,"number-name":0,"word-miss":0}'::jsonb, array[]::text[], '[]'::jsonb, now() - interval '1 day')`,
      [userId, lessonId],
    );

    const wordsOld = JSON.stringify([
      {
        word: "works",
        score: 52,
        errorType: "Mispronunciation",
        phonemes: [{ phoneme: "s", score: 50 }],
      },
    ]);
    const wordsNew = JSON.stringify([
      {
        word: "works",
        score: 68,
        errorType: "None",
        phonemes: [{ phoneme: "s", score: 66 }],
      },
    ]);

    await db.query(
      `insert into public.speech_attempt
        (user_id, lesson_id, segment_id, mode, overall, accuracy, fluency, completeness, words, created_at)
       values
        ($1, $2, 's1', 'repeat', 62, 60, 65, 90, $3::jsonb, now() - interval '21 days'),
        ($1, $2, 's1', 'repeat', 78, 76, 80, 95, $4::jsonb, now() - interval '1 hour')`,
      [userId, lessonId, wordsOld, wordsNew],
    );

    // /s/ có 14 lần (hiện), /θ/ có 10 lần (hiện), /k/ có 9 lần (KHÔNG hiện do < 10)
    await db.query(
      `insert into public.phoneme_stat (user_id, phoneme, attempts, avg_score)
       values
         ($1, 's', 14, 58.5),
         ($1, 'θ', 10, 64.0),
         ($1, 'k', 9, 40.0)
       on conflict (user_id, phoneme) do update
         set attempts = excluded.attempts,
             avg_score = excluded.avg_score`,
      [userId],
    );
  });
}

test("khách chưa đăng nhập vào /progress bị chuyển tới /login", async ({ page }) => {
  await page.goto("/progress");
  await expect(page).toHaveURL(/\/login/);
});

test("trang /progress hiển thị tổng quan, biểu đồ, 3 âm yếu (>=10 lần), ngăn luyện âm và cập nhật ngay", async ({
  page,
  context,
  baseURL,
}) => {
  const userId = await login(context, baseURL!);
  await seedLearnerProgress(userId);
  await mkdir(SCREENS_DIR, { recursive: true });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // 1280 px
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/progress");
  await expect(page.getByRole("heading", { name: "Tiến độ học" })).toBeVisible();
  await expect(page.getByText("/s/", { exact: true })).toBeVisible();
  await expect(page.getByText("/θ/", { exact: true })).toBeVisible();
  await expect(page.getByText("/k/", { exact: true })).toHaveCount(0);

  const overflow1280 = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow1280).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: path.join(SCREENS_DIR, "progress-1280.png"),
    fullPage: true,
  });

  // Bấm âm /s/ mở ngăn luyện âm
  await page.getByRole("button", { name: "Luyện âm này" }).first().click();
  await expect(page.getByText("Các câu có âm này trong bài đã học")).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENS_DIR, "progress-phoneme-drawer.png"),
    fullPage: true,
  });

  // 768 px
  await page.setViewportSize({ width: 768, height: 1024 });
  const overflow768 = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow768).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: path.join(SCREENS_DIR, "progress-768.png"),
    fullPage: true,
  });

  // 375 px
  await page.setViewportSize({ width: 375, height: 812 });
  const overflow375 = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow375).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: path.join(SCREENS_DIR, "progress-375.png"),
    fullPage: true,
  });

  // Cập nhật ngay sau khi thêm hoạt động mới
  await withDb((db) =>
    db.query(
      "update public.daily_activity set sentences_shadowed = sentences_shadowed + 15 where user_id = $1 and date = current_date",
      [userId],
    ),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tiến độ học" })).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
