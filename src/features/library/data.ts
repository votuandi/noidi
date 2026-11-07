import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CEFRS, sortLessons, type Cefr, type LibraryLessonBase } from "./filters";
import { learnerStates, stateOf, type LearnerState } from "./status";

export type LibraryLesson = LibraryLessonBase & { state: LearnerState };
type LessonRow = {
  id: string; slug: string; title: string; situation: string | null; topic: string;
  cefr: string; accent: string; duration_ms: number; wpm: number;
};
const columns = "id, slug, title, situation, topic, cefr, accent, duration_ms, wpm";
function lessonBase(row: LessonRow): LibraryLessonBase | null {
  if (!CEFRS.includes(row.cefr as Cefr)) return null;
  return { id: row.id, slug: row.slug, title: row.title, situation: row.situation,
    topic: row.topic, cefr: row.cefr as Cefr, accent: row.accent, durationMs: row.duration_ms, wpm: row.wpm };
}
export async function listLibrary(userId: string): Promise<{ kind: "ok"; lessons: LibraryLesson[] } | { kind: "error" }> {
  try {
    const client = await createServerSupabaseClient();
    const [lessons, progress, attempts] = await Promise.all([
      client.from("lesson").select(columns).eq("status", "published"),
      client.from("lesson_progress").select("lesson_id, completed_at").eq("user_id", userId),
      client.from("test_attempt").select("lesson_id, score").eq("user_id", userId),
    ]);
    if (lessons.error || progress.error || attempts.error) return { kind: "error" };
    const states = learnerStates(progress.data, attempts.data);
    const result: LibraryLesson[] = [];
    for (const row of lessons.data) {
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
    const client = await createServerSupabaseClient();
    const result = await client.from("lesson").select(`${columns}, media`).eq("slug", slug).eq("status", "published").maybeSingle();
    if (result.error) return { kind: "error" };
    if (!result.data) return { kind: "not-found" };
    const base = lessonBase(result.data);
    const media = result.data.media;
    if (!base || !media || typeof media !== "object" || Array.isArray(media) || typeof media.audio !== "string") return { kind: "not-found" };
    return { kind: "ok", lesson: { ...base, audioUrl: client.storage.from("lessons").getPublicUrl(media.audio).data.publicUrl,
      previewMs: Math.min(10_000, base.durationMs) } };
  } catch { return { kind: "error" }; }
}
