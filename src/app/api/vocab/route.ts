import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { readLimited } from "../../../lib/http/read-limited";
import { parseVocabBody } from "../../../features/vocab/save";
import { vocabFromPayload } from "../../../features/vocab/cards";

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);
  const user = await getCurrentUser();
  if (!user) return reply(401);
  const text = await readLimited(request, 1024);
  if (text === null) return reply(413);
  const body = parseVocabBody(text);
  if (!body) {
    try {
      const value = JSON.parse(text);
      if (value && typeof value.slug === "string" && (value.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value.slug))) return reply(404);
    } catch { /* JSON sai → 400. */ }
    return reply(400);
  }
  try {
    return await withUser(user, async db => {
      const lesson = await db.one<{ id: string; published: number }>("select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'", [body.slug]);
      if (!lesson || body.version > lesson.published) return reply(404);
      const content = await db.one<{ payload: unknown }>("select payload from public.lesson_content where lesson_id = $1 and version = $2", [lesson.id, body.version]);
      const card = vocabFromPayload(content?.payload).find(v => v.term === body.term);
      if (!card) return reply(404);
      if (body.saved) {
        await db.query("insert into public.vocab_item (user_id, term, lesson_id, segment_id) values ($1, $2, $3, $4) on conflict (user_id, lesson_id, term) do nothing", [user.id, body.term, lesson.id, card.segmentId]);
      } else {
        await db.query("delete from public.vocab_item where user_id = $1 and lesson_id = $2 and term = $3", [user.id, lesson.id, body.term]);
      }
      return reply(204);
    });
  } catch { return reply(500); }
}
