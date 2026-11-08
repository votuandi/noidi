import "server-only";
import { withUser } from "@/lib/db";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { segmentsFromPayload, type PlayerLesson } from "./controls";

type LearnResult = { kind: "ok"; lesson: PlayerLesson; positionMs: number } | { kind: "not-found" } | { kind: "error" };
export async function getLearnLesson(userId: string, slug: string): Promise<LearnResult> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { kind: "not-found" };
  try {
    return await withUser({ id: userId }, async db => {
      const [lesson, content, progress] = await Promise.all([
        db.one<{ slug: string; title: string; duration_ms: number; media: { audio?: unknown } }>("select slug, title, duration_ms, media from public.lesson where slug = $1 and status = 'published'", [slug]),
        db.one<{ payload: unknown }>("select c.payload from public.lesson_content c join public.lesson l on l.id = c.lesson_id and l.version = c.version where l.slug = $1 and l.status = 'published'", [slug]),
        db.one<{ position_ms: number }>("select p.position_ms from public.lesson_progress p join public.lesson l on l.id = p.lesson_id where l.slug = $1 and l.status = 'published' and p.user_id = $2", [slug, userId]),
      ]);
      const segments = segmentsFromPayload(content?.payload);
      if (!lesson || !segments || typeof lesson.media?.audio !== "string") return { kind: "not-found" };
      let audioUrl: string;
      try { audioUrl = lessonMediaUrl(lesson.media.audio); } catch { return { kind: "not-found" }; }
      return { kind: "ok", lesson: { slug: lesson.slug, title: lesson.title, durationMs: lesson.duration_ms, audioUrl, segments }, positionMs: progress?.position_ms ?? 0 };
    });
  } catch { return { kind: "error" }; }
}
