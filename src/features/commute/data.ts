import "server-only";
import { withUser } from "@/lib/db";
import { getLocalDateString } from "@/lib/scoring/quota";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { segmentsFromPayload } from "../player/controls";
import {
  buildCommutePlaylist,
  type CommuteLessonInput,
  type CommuteLowShadowInput,
  type CommutePlaylistData,
  type CommuteSegment,
} from "./playlist";

const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
const DEFAULT_DAILY_GOAL_MINUTES = 15;

type LessonContentRow = {
  lesson_id: string;
  slug: string;
  title: string;
  situation: string | null;
  topic: string;
  duration_ms: number;
  media: { audio?: unknown } | null;
  payload: unknown;
  updated_at?: string | Date;
};

type LowShadowRow = {
  lesson_id: string;
  slug: string;
  title: string;
  segment_id: string;
  overall: number | string;
  media: { audio?: unknown } | null;
  payload: unknown;
};

export type CommutePlaylistResult =
  | { kind: "ok"; data: CommutePlaylistData }
  | { kind: "error" };

function resolveAudioUrl(media: { audio?: unknown } | null | undefined): string {
  const raw = media?.audio;
  if (typeof raw !== "string" || !raw.trim()) return "";
  try {
    return lessonMediaUrl(raw.trim());
  } catch {
    return "";
  }
}

function toCommuteSegments(payload: unknown): CommuteSegment[] {
  const parsed = segmentsFromPayload(payload);
  if (!parsed) return [];
  return parsed.segments.map((s) => ({
    id: s.id,
    startMs: s.startMs,
    endMs: s.endMs,
    text: s.text,
    vi: s.vi,
  }));
}

function rowToLessonInput(row: LessonContentRow): CommuteLessonInput {
  return {
    lessonId: row.lesson_id,
    lessonSlug: row.slug,
    title: row.title,
    situation: row.situation,
    topic: row.topic,
    audioUrl: resolveAudioUrl(row.media),
    durationMs: row.duration_ms,
    segments: toCommuteSegments(row.payload),
  };
}

export async function getCommutePlaylist(userId: string): Promise<CommutePlaylistResult> {
  try {
    const data = await withUser({ id: userId }, async (db) => {
      const [profile, progressRows, lowShadowRows, fallbackRows] = await Promise.all([
        db.one<{ timezone: string | null; daily_minutes: number | null }>(
          "select timezone, daily_minutes from public.profile where user_id = $1",
          [userId],
        ),
        db.query<LessonContentRow>(
          `select l.id as lesson_id, l.slug, l.title, l.situation, l.topic, l.duration_ms,
                  coalesce(c.media, l.media) as media, c.payload, p.updated_at
           from public.lesson_progress p
           join public.lesson l on l.id = p.lesson_id
           join public.lesson_content c
             on c.lesson_id = l.id and c.version = coalesce(l.published_version, l.version)
           where p.user_id = $1
             and l.status = 'published'
           order by p.updated_at desc
           limit 10`,
          [userId],
        ),
        db.query<LowShadowRow>(
          `select latest.lesson_id, latest.slug, latest.title, latest.segment_id,
                  latest.overall, latest.media, latest.payload
           from (
             select distinct on (s.lesson_id, s.segment_id)
                    l.id as lesson_id, l.slug, l.title, s.segment_id, s.overall,
                    s.created_at, coalesce(c.media, l.media) as media, c.payload
             from public.speech_attempt s
             join public.lesson l on l.id = s.lesson_id
             join public.lesson_content c
               on c.lesson_id = l.id and c.version = coalesce(l.published_version, l.version)
             where s.user_id = $1
               and l.status = 'published'
               and s.overall is not null
             order by s.lesson_id, s.segment_id, s.created_at desc
           ) latest
           where latest.overall < 75
           order by latest.created_at desc
           limit 16`,
          [userId],
        ),
        db.query<LessonContentRow>(
          `select l.id as lesson_id, l.slug, l.title, l.situation, l.topic, l.duration_ms,
                  coalesce(c.media, l.media) as media, c.payload
           from public.lesson l
           join public.lesson_content c
             on c.lesson_id = l.id and c.version = coalesce(l.published_version, l.version)
           where l.status = 'published'
           order by l.updated_at desc
           limit 5`,
        ),
      ]);

      const timezone = profile?.timezone?.trim() || DEFAULT_TIMEZONE;
      const dailyGoalMinutes =
        profile?.daily_minutes && profile.daily_minutes > 0
          ? profile.daily_minutes
          : DEFAULT_DAILY_GOAL_MINUTES;
      const today = getLocalDateString(timezone);

      const activity = await db.one<{
        minutes: number;
        commute_minutes: number;
        commute_seconds: number;
      }>(
        "select minutes, commute_minutes, commute_seconds from public.daily_activity where user_id = $1 and date = $2",
        [userId, today],
      );

      const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const recentLessons: CommuteLessonInput[] = [];
      const weekLessons: CommuteLessonInput[] = [];

      progressRows.forEach((row, index) => {
        const input = rowToLessonInput(row);
        if (index === 0) {
          recentLessons.push(input);
          return;
        }
        const updatedMs = row.updated_at ? new Date(row.updated_at).getTime() : 0;
        if (Number.isFinite(updatedMs) && updatedMs >= sevenDaysAgoMs) {
          weekLessons.push(input);
        }
      });

      const lowShadowClips: CommuteLowShadowInput[] = [];
      for (const row of lowShadowRows) {
        const audioUrl = resolveAudioUrl(row.media);
        if (!audioUrl) continue;
        const segments = toCommuteSegments(row.payload);
        const matched = segments.find((seg) => seg.id === row.segment_id);
        if (!matched) continue;
        const score = Number(row.overall);
        if (!Number.isFinite(score)) continue;
        lowShadowClips.push({
          lessonId: row.lesson_id,
          lessonSlug: row.slug,
          lessonTitle: row.title,
          audioUrl,
          segment: matched,
          score,
        });
      }

      const fallbackLessons = fallbackRows.map(rowToLessonInput);

      const tracks = buildCommutePlaylist({
        recentLessons,
        weekLessons,
        lowShadowClips,
        fallbackLessons,
      });

      return {
        tracks,
        dailyGoal: {
          minutes: activity?.minutes ?? 0,
          commuteMinutes: activity?.commute_minutes ?? 0,
          commuteSeconds: activity?.commute_seconds ?? 0,
          dailyGoalMinutes,
        },
      };
    });

    return { kind: "ok", data };
  } catch {
    return { kind: "error" };
  }
}
