// Nạp các bài mẫu còn thiếu (db/seed/lessons) vào DB mà không xóa schema, rồi đồng bộ media seed lên kho (local hoặc S3).
import { connect, listSeedLessons, main } from "./lib.mjs";
import { seedErrorRules } from "./seed-error-rules.mjs";
import { seedStorage } from "./seed-storage.mjs";

await main(async () => {
  const lessons = listSeedLessons();
  const client = await connect();
  let inserted = 0;
  try {
    await client.query("begin");
    for (const { slug, version, lesson } of lessons) {
      const media = {
        audio: `${slug}/v${version}/${lesson.media.audio}`,
        video: lesson.media.video ? `${slug}/v${version}/${lesson.media.video}` : null,
      };
      const { rows } = await client.query(
        `insert into public.lesson (slug, title, situation, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, 'published', $12)
         on conflict (slug) do nothing
         returning id`,
        [
          slug, lesson.title, lesson.situation ?? null, lesson.topic, lesson.cefr, lesson.accent,
          lesson.durationMs, lesson.wpm, JSON.stringify(media), lesson.source, lesson.license, version,
        ],
      );
      if (rows[0]) {
        await client.query(
          "insert into public.lesson_content (lesson_id, version, payload) values ($1, $2, $3::jsonb)",
          [rows[0].id, version, JSON.stringify(lesson)],
        );
        inserted++;
      }
    }
    await client.query("commit");
    console.log(inserted ? `ĐẠT  nạp ${inserted} bài mẫu vào DB` : "ĐẠT  bài mẫu đã có sẵn trong DB");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
  await seedErrorRules();
  await seedStorage();
});
