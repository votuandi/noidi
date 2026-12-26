import { readLimited } from "../../../lib/http/read-limited";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { mainIdeaFrom, parseListenPassBody } from "../../../features/listening/passes";
import { recordListenPassMinutes } from "../../../features/progress/record";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new Response(null, { status, headers });
export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);
  const user = await getCurrentUser();
  if (!user) return reply(401);
  const text = await readLimited(request, 1024);
  if (text === null) return reply(413);
  const body = parseListenPassBody(text);
  if (!body) {
    try {
      const value = JSON.parse(text);
      if (value && typeof value.slug === "string" && (value.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value.slug))) return reply(404);
    } catch { /* Invalid JSON. */ }
    return reply(400);
  }
  try {
    return await withUser(user, async db => {
      const lesson = await db.one<{ id: string; published: number; duration_ms?: number }>("select id, coalesce(published_version, version) as published, duration_ms from public.lesson where slug = $1 and status = 'published'", [body.slug]);
      if (!lesson) return reply(404);
      const content = await db.one<{ payload: { tests?: unknown } }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, body.version]);
      if (!content || body.version > lesson.published) return reply(400);
      // Câu ý chính lượt 1 là câu tự kiểm, không phải điểm: chấm bao nhiêu lần cũng được, main_idea_correct là tín hiệu tự khai.
      // Chấm theo phiên bản đã ghim (giống complete) để phản hồi trên UI khớp với giá trị ghi vào DB.
      if (body.action === "check-main-idea") {
        const pin = await db.one<{ content_version: number | null }>("select content_version from public.lesson_progress where user_id = $1 and lesson_id = $2", [user.id, lesson.id]);
        const pinnedVersion = pin?.content_version ?? body.version;
        const source = pinnedVersion === body.version ? content : await db.one<{ payload: { tests?: unknown } }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, pinnedVersion]);
        const q = mainIdeaFrom(source?.payload?.tests);
        return q ? Response.json({ correct: body.answer === q.answer }, { headers }) : reply(404);
      }
      if (body.action === "complete") await db.query("insert into public.lesson_progress (user_id, lesson_id, step, content_version) values ($1,$2,'listen',$3) on conflict do nothing", [user.id, lesson.id, body.version]);
      const p = await db.one<{ step: string; listen_passes: number; content_version: number | null }>("select step, listen_passes, content_version from public.lesson_progress where user_id = $1 and lesson_id = $2 for update", [user.id, lesson.id]);
      if (body.action === "skip-to-test") {
        if (!p || p.step !== "listen" || p.listen_passes < 1) return reply(409);
        await db.query("update public.lesson_progress set step = 'test' where user_id = $1 and lesson_id = $2", [user.id, lesson.id]);
        return reply(204);
      }
      if (!p || p.step !== "listen" || p.listen_passes !== body.pass - 1) return reply(409);
      const version = p.content_version ?? body.version;
      const pinned = version === body.version ? content : await db.one<{ payload: { tests?: unknown } }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, version]);
      if (!pinned) return reply(400);
      const q = mainIdeaFrom(pinned.payload?.tests);
      if (body.pass === 1 && (q ? body.answer === null : body.answer !== null)) return reply(400);
      await db.query("insert into public.listen_pass (user_id, lesson_id, content_version, pass, captions_used, main_idea_answer, main_idea_correct, self_rating) values ($1,$2,$3,$4,$5,$6,$7,$8)", [user.id, lesson.id, version, body.pass, body.pass === 2 ? false : body.captionsUsed, body.answer, body.pass === 1 && q ? body.answer === q.answer : null, body.rating]);
      await db.query("update public.lesson_progress set listen_passes = $3, position_ms = 0, step = case when $3 = 3 then 'test' else 'listen' end, content_version = coalesce(content_version, $4) where user_id = $1 and lesson_id = $2", [user.id, lesson.id, body.pass, version]);
      await recordListenPassMinutes(db, {
        userId: user.id,
        durationMs: lesson.duration_ms,
      });
      return reply(204);
    });
  } catch { return reply(500); }
}
