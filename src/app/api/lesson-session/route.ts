import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { readLimited } from "../../../lib/http/read-limited";
import {
  isValidLessonSlug,
  parseLessonSessionBody,
} from "../../../features/today/stats";

const MAX_BYTES = 512;

const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return reply(403);
  }

  const user = await getCurrentUser();
  if (!user) {
    return reply(401);
  }

  const text = await readLimited(request, MAX_BYTES);
  if (text === null) {
    return reply(413);
  }

  const body = parseLessonSessionBody(text);
  if (!body) {
    try {
      const value = JSON.parse(text);
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        typeof (value as Record<string, unknown>).slug === "string" &&
        !isValidLessonSlug((value as Record<string, unknown>).slug)
      ) {
        return reply(404);
      }
    } catch {
      // JSON lỗi → 400.
    }
    return reply(400);
  }

  try {
    return await withUser(user, async (db) => {
      const lesson = await db.one<{ id: string }>(
        "select id from public.lesson where slug = $1 and status = 'published'",
        [body.slug],
      );
      if (!lesson) {
        return reply(404);
      }

      await db.query(
        "select pg_advisory_xact_lock(hashtext($1), hashtext($2))",
        [user.id, lesson.id],
      );

      const recent = await db.one(
        "select 1 from public.lesson_session_start where user_id = $1 and lesson_id = $2 and started_at >= now() - interval '30 minutes' limit 1",
        [user.id, lesson.id],
      );

      if (!recent) {
        await db.query(
          "insert into public.lesson_session_start (user_id, lesson_id, source) values ($1, $2, $3)",
          [user.id, lesson.id, body.source],
        );
      }

      return reply(204);
    });
  } catch {
    return reply(500);
  }
}
