import "server-only";
import { withUser } from "@/lib/db";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { CEFRS, sortLessons, type Cefr, type LibraryLessonBase } from "./filters";
import { learnerStates, stateOf, type LearnerState } from "./status";

export type LibraryLesson = LibraryLessonBase & { state: LearnerState };
type LessonRow = {
  id: string; slug: string; title: string; situation: string | null; topic: string;
  cefr: string; accent: string; duration_ms: number; wpm: number; source?: string | null;
};
// Metadata trên lesson luôn thuộc phiên bản đã xuất bản, kể cả khi có bản nháp mới.
const columns = "id, slug, title, situation, topic, cefr, accent, duration_ms, wpm, source";
function lessonBase(row: LessonRow): LibraryLessonBase | null {
  if (!CEFRS.includes(row.cefr as Cefr)) return null;
  return { id: row.id, slug: row.slug, title: row.title, situation: row.situation,
    topic: row.topic, cefr: row.cefr as Cefr, accent: row.accent, durationMs: row.duration_ms, wpm: row.wpm,
    source: row.source ?? null };
}
export async function listLibrary(userId: string): Promise<{ kind: "ok"; lessons: LibraryLesson[] } | { kind: "error" }> {
  try {
    // RLS: noidi_app thay mặt người học; vẫn lọc published tường minh (admin đọc được cả bài nháp qua policy).
    const [lessons, progress, attempts] = await withUser({ id: userId }, (db) => Promise.all([
      db.query<LessonRow>(`select ${columns} from public.lesson where status = 'published'`),
      db.query<{ lesson_id: string; completed_at: string | null }>("select lesson_id, completed_at from public.lesson_progress where user_id = $1", [userId]),
      db.query<{ lesson_id: string; score: number }>("select lesson_id, score from public.test_attempt where user_id = $1", [userId]),
    ]));
    const states = learnerStates(progress, attempts);
    const result: LibraryLesson[] = [];
    for (const row of lessons) {
      const base = lessonBase(row);
      if (base) result.push({ ...base, state: stateOf(states, base.id) });
    }
    return { kind: "ok", lessons: sortLessons(result) };
  } catch { return { kind: "error" }; }
}
export type LessonIntro = LibraryLessonBase & { audioUrl: string; previewMs: number };
export async function getPublishedLesson(slug: string): Promise<{ kind: "ok"; lesson: LessonIntro } | { kind: "not-found" } | { kind: "error" }> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { kind: "not-found" };
  try {
    const row = await withUser(null, (db) => db.one<LessonRow & { media: unknown }>(
      `select ${columns}, media from public.lesson where slug = $1 and status = 'published'`, [slug]));
    if (!row) return { kind: "not-found" };
    const base = lessonBase(row);
    const media = row.media;
    if (!base || !media || typeof media !== "object" || Array.isArray(media) || !("audio" in media) || typeof media.audio !== "string") return { kind: "not-found" };
    return { kind: "ok", lesson: { ...base, audioUrl: lessonMediaUrl(media.audio), previewMs: Math.min(10_000, base.durationMs) } };
  } catch { return { kind: "error" }; }
}
