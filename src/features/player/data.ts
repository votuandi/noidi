import { mainIdeaFrom, type MainIdeaQuestion, type ListenProgress } from "../listening/passes";
import { publicDictationFrom, type DictationPublicItem } from "../tests/dictation";
import { publicGapsFrom, type GapPublicItem } from "../tests/gaps";
import { publicMcqFrom, type McqPublicQuestion } from "../tests/mcq";
import {
  publicSummaryFrom,
  SUMMARY_DAILY_LIMIT,
  type SummaryPublic,
} from "../tests/summary";
import { sortCards, vocabFromPayload, type VocabCard } from "../vocab/cards";
import "server-only";
import { withUser } from "@/lib/db";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { segmentsFromPayload, type PlayerLesson } from "./controls";

function normalizeTimezone(tz: string | null | undefined): string {
  const candidate = tz?.trim();
  if (!candidate) return "Asia/Ho_Chi_Minh";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return "Asia/Ho_Chi_Minh";
  }
}

type LearnResult = { kind: "ok"; lesson: PlayerLesson; positionMs: number; version: number; vocab: VocabCard[]; savedTerms: string[]; hasProgress: boolean; progress: ListenProgress; mainIdea: MainIdeaQuestion | null; mcq: McqPublicQuestion[]; gaps: GapPublicItem[]; dictation: DictationPublicItem[]; summary: SummaryPublic | null; summaryRemainingToday: number; firstRating: number | null } | { kind: "not-found" } | { kind: "error" };
export async function getLearnLesson(userId: string, slug: string): Promise<LearnResult> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { kind: "not-found" };
  try {
    return await withUser({ id: userId }, async db => {
      const [lesson, progress, profile] = await Promise.all([
        db.one<{ id: string; version: number; slug: string; title: string; duration_ms: number; media: { audio?: unknown } }>("select id, coalesce(published_version, version) as version, slug, title, duration_ms, media from public.lesson where slug = $1 and status = 'published'", [slug]),
        db.one<{ position_ms: number; content_version: number | null; completed_at: string | null; step: string; listen_passes: ListenProgress["listenPasses"] }>("select p.step, p.listen_passes, p.position_ms, p.content_version, p.completed_at from public.lesson_progress p join public.lesson l on l.id = p.lesson_id where l.slug = $1 and l.status = 'published' and p.user_id = $2", [slug, userId]),
        db.one<{ timezone: string | null }>("select timezone from public.profile where user_id = $1", [userId]),
      ]);
      if (!lesson) return { kind: "not-found" };
      const timezone = normalizeTimezone(profile?.timezone);
      const version = progress && progress.completed_at === null && progress.content_version !== null && progress.content_version <= lesson.version ? progress.content_version : lesson.version;
      const [content, saved, first, summaryUsage] = await Promise.all([
        db.one<{ payload: unknown; media: { audio?: unknown } }>("select c.payload, coalesce(c.media, l.media) as media from public.lesson_content c join public.lesson l on l.id = c.lesson_id where c.lesson_id = $1 and c.version = $2", [lesson.id, version]),
        db.query<{ term: string }>("select term from public.vocab_item where user_id = $1 and lesson_id = $2", [userId, lesson.id]),
        db.one<{ self_rating: number | null }>("select self_rating from public.listen_pass where user_id=$1 and lesson_id=$2 and pass=1 order by completed_at desc limit 1", [userId, lesson.id]),
        db.one<{ count: number }>("select count(*)::int as count from public.summary_attempt where user_id = $1 and (created_at at time zone $2)::date = (now() at time zone $2)::date", [userId, timezone]),
      ]);
      const segments = segmentsFromPayload(content?.payload);
      if (!lesson || !segments || typeof content?.media?.audio !== "string") return { kind: "not-found" };
      let audioUrl: string;
      try { audioUrl = lessonMediaUrl(content!.media.audio as string); } catch { return { kind: "not-found" }; }
      const q = mainIdeaFrom((content?.payload as { tests?: unknown } | undefined)?.tests);
      const summaryRemainingToday = Math.max(0, SUMMARY_DAILY_LIMIT - (summaryUsage?.count ?? 0));
      return { kind: "ok", progress: { step: progress?.step === "test" ? "test" : "listen", listenPasses: progress?.listen_passes ?? 0 }, mainIdea: q ? { question: q.question, options: q.options } : null, mcq: publicMcqFrom(content?.payload), gaps: publicGapsFrom(content?.payload), dictation: publicDictationFrom(content?.payload), summary: publicSummaryFrom(content?.payload), summaryRemainingToday, firstRating: first?.self_rating ?? null, lesson: { slug: lesson.slug, title: lesson.title, durationMs: lesson.duration_ms, audioUrl, ...segments }, positionMs: progress?.position_ms ?? 0, version, vocab: sortCards(vocabFromPayload(content?.payload), segments.segments.map(s => s.id)), savedTerms: saved.map(v => v.term), hasProgress: progress !== null };
    });
  } catch { return { kind: "error" }; }
}
