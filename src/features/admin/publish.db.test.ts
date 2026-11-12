// Test tích hợp với Postgres thật (cần npm run db:start). Bỏ qua khi không có NOIDI_DB_TESTS=1.
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { typeParsers } from "../../lib/db/pool";

const enabled = process.env.NOIDI_DB_TESTS === "1";

describe.skipIf(!enabled)("đưa bài lên (Postgres)", () => {
  let pool: Pool;
  const slug = `dbtest-publish-${Date.now()}`;
  const payload = (title: string) => ({ id: slug, title, topic: "t", cefr: "B1", accent: "en-US", durationMs: 1000, wpm: 120, source: "original-tts", license: "owned", media: { audio: "audio.m4a" }, segments: [{ id: "s1" }] });
  const ingest = (version: number, title: string) => pool.query("select public.ingest_lesson_draft($1::jsonb, $2::jsonb, $3, null, null) as v",
    [JSON.stringify(payload(title)), JSON.stringify({ audio: `${slug}/v${version}/audio.m4a`, video: null }), version]);
  // Truy vấn người học (src/features/player/data.ts): phiên bản xuất bản + media theo phiên bản.
  const learner = async (version: number) => (await pool.query(
    "select coalesce(l.published_version, l.version) as v, c.payload ->> 'title' as title, coalesce(c.media, l.media) ->> 'audio' as audio from public.lesson l join public.lesson_content c on c.lesson_id = l.id and c.version = $2 where l.slug = $1", [slug, version])).rows[0];

  beforeAll(() => { pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://noidi:noidi@127.0.0.1:55432/noidi", types: typeParsers }); });
  afterAll(async () => {
    await pool.query("delete from public.lesson where slug = $1", [slug]);
    await pool.end();
  });

  it("đưa lên hai lần ra v1, v2; bài published vẫn giữ v1 và audio v1", async () => {
    expect((await ingest(1, "Một")).rows[0].v).toBe(1);
    await pool.query("update public.lesson set status = 'published', published_version = 1 where slug = $1", [slug]);
    expect((await ingest(2, "Hai")).rows[0].v).toBe(2);
    const lesson = (await pool.query("select version, published_version, status, title from public.lesson where slug = $1", [slug])).rows[0];
    expect(lesson).toMatchObject({ version: 2, published_version: 1, status: "published", title: "Một" });
    expect(await learner(1)).toMatchObject({ v: 1, audio: `${slug}/v1/audio.m4a` });
    expect((await learner(2)).audio).toBe(`${slug}/v2/audio.m4a`);
  });
  it("sai phiên bản bị từ chối (stale_version)", async () => {
    await expect(ingest(2, "Lại")).rejects.toThrow(/stale_version/);
  });
});
