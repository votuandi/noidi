import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { parseProgressBody } from "../../../features/player/progress";

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);
  const user = await getCurrentUser();
  if (!user) return reply(401);
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > 1024) return reply(413);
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
      const lesson = await db.one<{ id: string; duration_ms: number }>("select id, duration_ms from public.lesson where slug = $1 and status = 'published'", [body.slug]);
      if (!lesson) return reply(404);
      if (body.positionMs > lesson.duration_ms) return reply(400);
      await db.query("insert into public.lesson_progress (user_id, lesson_id, step, position_ms) values ($1, $2, 'listen', $3) on conflict (user_id, lesson_id) do update set position_ms = excluded.position_ms", [user.id, lesson.id, body.positionMs]);
      return reply(204);
    });
  } catch { return reply(500); }
}
