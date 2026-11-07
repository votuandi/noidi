import fs from "node:fs";
import path from "node:path";
import { ROOT, listSeedLessons } from "./lib.mjs";

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

try {
  // Hiện seed chỉ có v1: lấy bản mới nhất cho mỗi slug, bỏ qua bản cũ.
  const latest = new Map();
  for (const item of listSeedLessons()) latest.set(item.slug, item);
  const blocks = [...latest.values()].map(({ slug, version, lesson }) => {
    const prefix = `${slug}/v${version}/`;
    const media = { audio: prefix + lesson.media.audio, video: lesson.media.video ? prefix + lesson.media.video : null };
    const values = [slug, lesson.title, lesson.topic, lesson.cefr, lesson.accent].map(quote);
    values.splice(2, 0, lesson.situation == null ? "null" : quote(lesson.situation));
    values.push(lesson.durationMs, lesson.wpm, `${quote(JSON.stringify(media))}::jsonb`, quote(lesson.source), quote(lesson.license), "'published'", version);
    return `-- ${slug} v${version}
with l as (
  insert into public.lesson (slug, title, situation, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version)
  values (${values.join(", ")})
  returning id
)
insert into public.lesson_content (lesson_id, version, payload)
select id, ${version}, ${quote(JSON.stringify(lesson))}::jsonb from l;`;
  });
  const expected = [
    "-- Sinh tự động bởi supabase/scripts/seed-sql.mjs từ supabase/seed/lessons — không sửa tay.",
    "-- Chạy sau migration trong `supabase db reset`. Media tải lên bucket `lessons` bằng npm run db:seed:storage.",
    "", blocks.join("\n\n"),
  ].join("\n") + "\n";
  const target = path.join(ROOT, "supabase/seed.sql");
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(target) || fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== expected) {
      throw new Error("supabase/seed.sql lệch với supabase/seed/lessons — chạy npm run db:seed:sql");
    }
    console.log(`ĐẠT  seed.sql khớp ${latest.size} bài seed`);
  } else {
    fs.writeFileSync(target, expected);
  }
} catch (error) {
  console.error(`LỖI  ${error.message}`);
  process.exit(1);
}
