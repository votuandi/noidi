import { withUser, type DbUser } from "@/lib/db";
import { DEFAULT_TIMEZONE, getLocalDateString } from "../../lib/scoring/quota";
import { DEFAULT_DAILY_GOAL_MINUTES } from "../progress/metrics";
import { DEFAULT_LEVEL, parseCefrLevel } from "../placement/config";
import { segmentsFromPayload } from "../player/controls";
import {
  pickLowestSentencesThisWeek,
  type LowestSentenceItem,
  type SpeechAttemptRow,
} from "./lowest-sentences";
import {
  pickTodayLessons,
  type TodayLessonItem,
  type TodayProgressRow,
  type TodayRecommendation,
} from "./recommend";

export type TodayPageData = {
  recommendation: TodayRecommendation;
  lowestSentences: LowestSentenceItem[];
  dueVocabCount: number;
  todayMinutes: number;
  dailyGoalMinutes: number;
  onboardingCompleted: boolean;
};

export type TodayDataResult =
  | { kind: "ok"; data: TodayPageData }
  | { kind: "error" };

type LessonDbRow = {
  id: string;
  slug: string;
  title: string;
  situation: string | null;
  topic: string;
  cefr: string;
  accent: string;
  duration_ms: number;
  wpm: number;
  created_at: string | Date;
};

type ProgressDbRow = {
  lesson_id: string;
  step: string;
  listen_passes: number;
  completed_at: string | Date | null;
  updated_at: string | Date;
};

type ProfileDbRow = {
  listen_level: string | null;
  speak_level: string | null;
  goal: string | null;
  daily_minutes: number | null;
  timezone: string | null;
  onboarding_completed_at: string | Date | null;
};

type VocabCountDbRow = {
  count: number | string;
};

type SpeechAttemptDbRow = {
  lesson_id: string;
  lesson_slug: string;
  lesson_title: string;
  segment_id: string;
  overall: number | string;
  created_at: string | Date;
  payload: unknown;
};

type DailyActivityDbRow = {
  minutes: number | string;
};

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function getTodayData(
  user: DbUser,
  now = new Date(),
): Promise<TodayDataResult> {
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);

  try {
    const data = await withUser(user, async (db) => {
      // Một transaction withUser dùng chung một pg.Client nên chạy tuần tự để tránh cảnh báo concurrent query của pg.
      const lessonRows = await db.query<LessonDbRow>(
        "select id, slug, title, situation, topic, cefr, accent, duration_ms, wpm, created_at from public.lesson where status = 'published'",
      );
      const progressRows = await db.query<ProgressDbRow>(
        "select lesson_id, step, listen_passes, completed_at, updated_at from public.lesson_progress where user_id = $1",
        [user.id],
      );
      const profile = await db.one<ProfileDbRow>(
        "select listen_level, speak_level, goal, daily_minutes, timezone, onboarding_completed_at from public.profile where user_id = $1",
        [user.id],
      );
      const vocabRow = await db.one<VocabCountDbRow>(
        "select count(*)::int as count from public.vocab_item where user_id = $1 and due_at <= $2",
        [user.id, now.toISOString()],
      );
      const attemptRows = await db.query<SpeechAttemptDbRow>(
        `with latest_per_segment as (
          select distinct on (sa.lesson_id, sa.segment_id)
            sa.lesson_id,
            l.slug as lesson_slug,
            l.title as lesson_title,
            coalesce(l.published_version, l.version) as content_version,
            sa.segment_id,
            sa.overall,
            sa.created_at
          from public.speech_attempt sa
          join public.lesson l
            on l.id = sa.lesson_id
           and l.status = 'published'
          where sa.user_id = $1
            and sa.mode = 'repeat'
            and sa.overall is not null
            and sa.created_at >= $2
          order by sa.lesson_id, sa.segment_id, sa.created_at desc
        ),
        top_lowest as (
          select
            lesson_id,
            lesson_slug,
            lesson_title,
            content_version,
            segment_id,
            overall,
            created_at
          from latest_per_segment
          order by overall asc, created_at desc, segment_id asc
          limit 5
        )
        select
          t.lesson_id,
          t.lesson_slug,
          t.lesson_title,
          t.segment_id,
          t.overall,
          t.created_at,
          lc.payload
        from top_lowest t
        left join public.lesson_content lc
          on lc.lesson_id = t.lesson_id
         and lc.version = t.content_version
        order by t.overall asc, t.created_at desc, t.segment_id asc`,
        [user.id, sevenDaysAgo.toISOString()],
      );

      const timezone = profile?.timezone?.trim() || DEFAULT_TIMEZONE;
      const todayDate = getLocalDateString(timezone, now);

      const activityRow = await db.one<DailyActivityDbRow>(
        "select minutes from public.daily_activity where user_id = $1 and date = $2",
        [user.id, todayDate],
      );

      const lessons: TodayLessonItem[] = lessonRows.map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        situation: row.situation,
        topic: row.topic,
        cefr: parseCefrLevel(row.cefr) ?? DEFAULT_LEVEL,
        accent: row.accent,
        durationMs: Number(row.duration_ms),
        wpm: Number(row.wpm),
        createdAt: toIsoString(row.created_at),
      }));

      const progress: TodayProgressRow[] = progressRows.map((row) => ({
        lessonId: row.lesson_id,
        step: row.step,
        listenPasses: Number(row.listen_passes),
        completedAt: row.completed_at ? toIsoString(row.completed_at) : null,
        updatedAt: toIsoString(row.updated_at),
      }));

      const recommendation = pickTodayLessons({
        lessons,
        progress,
        listenLevel: profile?.listen_level ?? null,
        goal: profile?.goal ?? null,
      });

      const segmentCache = new Map<
        string,
        Map<string, { text: string; vi: string | null }>
      >();
      const speechRows: SpeechAttemptRow[] = [];

      for (const row of attemptRows) {
        let segMap = segmentCache.get(row.lesson_id);
        if (!segMap) {
          segMap = new Map();
          const parsed = segmentsFromPayload(row.payload);
          if (parsed) {
            for (const seg of parsed.segments) {
              segMap.set(seg.id, { text: seg.text, vi: seg.vi });
            }
          }
          segmentCache.set(row.lesson_id, segMap);
        }

        const seg = segMap.get(row.segment_id);
        if (!seg) continue;

        const overall = Number(row.overall);
        if (!Number.isFinite(overall)) continue;

        speechRows.push({
          lessonId: row.lesson_id,
          lessonSlug: row.lesson_slug,
          lessonTitle: row.lesson_title,
          segmentId: row.segment_id,
          text: seg.text,
          vi: seg.vi,
          overall,
          createdAt: toIsoString(row.created_at),
        });
      }

      const lowestSentences = pickLowestSentencesThisWeek(speechRows, 5);
      const dailyGoalMinutes =
        profile?.daily_minutes && profile.daily_minutes > 0
          ? profile.daily_minutes
          : DEFAULT_DAILY_GOAL_MINUTES;
      const todayMinutes = Math.max(
        0,
        Math.round(Number(activityRow?.minutes ?? 0)),
      );
      const dueVocabCount = Math.max(0, Number(vocabRow?.count ?? 0));

      return {
        recommendation,
        lowestSentences,
        dueVocabCount,
        todayMinutes,
        dailyGoalMinutes,
        onboardingCompleted: Boolean(profile?.onboarding_completed_at),
      };
    });

    return { kind: "ok", data };
  } catch {
    return { kind: "error" };
  }
}
