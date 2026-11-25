import { readLimited } from "../../../lib/http/read-limited";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { parseProgressBody } from "../../../features/player/progress";

const MAX_BYTES = 1024;
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);
  const user = await getCurrentUser();
  if (!user) return reply(401);
  const text = await readLimited(request, MAX_BYTES);
  if (text === null) return reply(413);
  const body = parseProgressBody(text);
  if (!body) {
    // Slug sai định dạng được phân biệt với body sai kiểu theo hợp đồng route.
    try {
      const value = JSON.parse(text);
      if (value && typeof value.slug === "string" && (value.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value.slug))) return reply(404);
    } catch { /* JSON sai → 400. */ }
    return reply(400);
  }
  try {
    return await withUser(user, async db => {
      const lesson = await db.one<{ id: string; duration_ms: number; published: number }>("select id, duration_ms, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'", [body.slug]);
      if (!lesson) return reply(404);
      if (body.positionMs > lesson.duration_ms) return reply(400);
      const content = await db.one("select 1 from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, body.version]);
      if (!content || body.version > lesson.published) return reply(400);
      if (body.pass === 1) await db.query("insert into public.lesson_progress (user_id, lesson_id, step, position_ms, content_version) values ($1, $2, 'listen', $3, $4) on conflict (user_id, lesson_id) do update set position_ms = excluded.position_ms, content_version = coalesce(public.lesson_progress.content_version, excluded.content_version) where public.lesson_progress.step = 'listen' and public.lesson_progress.listen_passes = 0", [user.id, lesson.id, body.positionMs, body.version]);
      else await db.query("update public.lesson_progress set position_ms = $3, content_version = coalesce(content_version, $4) where user_id = $1 and lesson_id = $2 and step = 'listen' and listen_passes = $5 - 1", [user.id, lesson.id, body.positionMs, body.version, body.pass]);
      return reply(204);
    });
  } catch { return reply(500); }
}
