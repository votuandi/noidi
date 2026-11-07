import { userIdByEmail, withDb } from "./db";

export async function setLessonStatus(slug: string, status: "draft" | "published" | "archived"): Promise<void> {
  const { rowCount } = await withDb((client) => client.query("update public.lesson set status = $2 where slug = $1", [slug, status]));
  if (!rowCount) throw new Error(`Không có bài ${slug}`);
}
export async function insertPerfLessons(n: number): Promise<void> {
  const lessons = Array.from({ length: n }, (_, i) => {
    const slug = `perf-lesson-${String(i + 1).padStart(3, "0")}`;
    return {
      slug, title: `Bài đo hiệu năng ${i + 1}`, situation: "Trao đổi tiến độ công việc với đồng nghiệp.",
      topic: i % 2 ? "calls" : "meetings", cefr: ["A2", "B1", "B2"][i % 3],
      accent: i % 2 ? "en-IN" : "en-US", duration_ms: 30_000 + (i % 15) * 10_000, wpm: 140,
      media: { audio: `${slug}/v1/audio.m4a`, video: null },
      source: "original-tts", license: "owned", status: "published", version: 1,
    };
  });
  await withDb((client) => client.query(
    `insert into public.lesson (slug, title, situation, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
     select slug, title, situation, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version
     from json_populate_recordset(null::public.lesson, $1)`, [JSON.stringify(lessons)]));
}
export async function deletePerfLessons(): Promise<void> {
  await withDb((client) => client.query("delete from public.lesson where slug like 'perf-lesson-%'"));
}

// Ghi tiến độ và điểm cho người học (chỉ dùng trong e2e, bằng quyền owner).
export async function setLearnerProgress(email: string, slug: string, progress: { completed: boolean; scores?: number[] }): Promise<void> {
  const userId = await userIdByEmail(email);
  await withDb(async (client) => {
    const lesson = (await client.query<{ id: string }>("select id from public.lesson where slug = $1", [slug])).rows[0];
    if (!lesson) throw new Error(`Không có bài ${slug}`);
    await client.query(
      `insert into public.lesson_progress (user_id, lesson_id, step, completed_at) values ($1, $2, $3, $4)
       on conflict (user_id, lesson_id) do update set step = excluded.step, completed_at = excluded.completed_at`,
      [userId, lesson.id, progress.completed ? "shadowing" : "listen", progress.completed ? new Date().toISOString() : null]);
    for (const score of progress.scores ?? []) {
      await client.query("insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'mcq', '[]', $3)", [userId, lesson.id, score]);
    }
  });
}
