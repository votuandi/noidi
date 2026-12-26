import { mainIdeaFrom, type MainIdeaQuestion, type ListenProgress } from "../listening/passes";
import { publicDictationFrom, type DictationPublicItem } from "../tests/dictation";
import { publicGapsFrom, type GapPublicItem } from "../tests/gaps";
import { publicMcqFrom, type McqPublicQuestion } from "../tests/mcq";
import {
  compareWithRecentLessons,
  hydrateMissedSentences,
  normalizeErrorStats,
  normalizeMissedDetails,
  summarizeAttemptHistory,
  type ListeningPartKey,
  type ListeningResultPayload,
  type ListeningResultSnapshot,
} from "../tests/results";
import {
  publicSummaryFrom,
  SUMMARY_DAILY_LIMIT,
  type SummaryPublic,
} from "../tests/summary";
import { sortCards, vocabFromPayload, type VocabCard } from "../vocab/cards";
import { buildShadowFullHistory, SHADOW_PASS_SCORE } from "../shadowing/passages";
import { extractShadowSegmentIds } from "../shadowing/queue";
import "server-only";
import { withUser } from "@/lib/db";
import { parseRetentionDays, type RetentionDays } from "@/lib/privacy/retention";
import {
  groupSavedRecordingsByItemKey,
  speechItemKey,
  type StoredAttemptRow,
} from "@/lib/scoring/recordings";
import {
  getActiveSpeechThresholds,
  isCefrLevel,
  type CefrLevel,
  type SpeechColorThresholds,
} from "@/lib/scoring/thresholds";
import type { SavedRecordingPair, ShadowFullHistory } from "@/lib/scoring/types";
import { lessonMediaUrl } from "@/lib/storage/objects";
import { extractShadowPassages, segmentsFromPayload, type PlayerLesson } from "./controls";

type DbListeningResultRow = {
  id: string;
  attempt_no: number;
  mcq_score: number | string | null;
  gap_score: number | string | null;
  dictation_score: number | string | null;
  summary_score: number | string | null;
  overall_score: number | string;
  error_stats: unknown;
  missed_segment_ids: string[] | null;
  missed_details: unknown;
  created_at: string | Date;
};

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toTimestampMs(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapResultRow(row: DbListeningResultRow): ListeningResultSnapshot {
  return {
    id: row.id,
    attemptNo: row.attempt_no,
    createdAt: toIsoString(row.created_at),
    scores: {
      mcq: toNumber(row.mcq_score),
      gap: toNumber(row.gap_score),
      dictation: toNumber(row.dictation_score),
      summary: toNumber(row.summary_score),
    },
    overallScore: toNumber(row.overall_score) ?? 0,
    errorStats: normalizeErrorStats(row.error_stats),
    missedSegmentIds: Array.isArray(row.missed_segment_ids) ? row.missed_segment_ids : [],
    missedDetails: normalizeMissedDetails(row.missed_details),
  };
}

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

type LearnResult =
  | {
      kind: "ok";
      lesson: PlayerLesson;
      positionMs: number;
      version: number;
      vocab: VocabCard[];
      savedTerms: string[];
      hasProgress: boolean;
      progress: ListenProgress;
      mainIdea: MainIdeaQuestion | null;
      mcq: McqPublicQuestion[];
      gaps: GapPublicItem[];
      dictation: DictationPublicItem[];
      summary: SummaryPublic | null;
      summaryRemainingToday: number;
      firstRating: number | null;
      listeningResult: ListeningResultPayload;
      shadowSegmentIds: string[];
      shadowPassages: string[][] | null;
      learnerLevel: CefrLevel | null;
      speechThresholds: SpeechColorThresholds;
      previousSpeechScores: Record<string, number>;
      savedSpeechRecordings: Record<string, SavedRecordingPair>;
      hasPassedShadowText: boolean;
      shadowBlindRequirePass: boolean;
      recordingRetentionDays: RetentionDays;
      needsRecordingConsent: boolean;
      shadowFullHistory: ShadowFullHistory | null;
    }
  | { kind: "not-found" }
  | { kind: "error" };

export async function getLearnLesson(userId: string, slug: string): Promise<LearnResult> {
  if (slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { kind: "not-found" };
  try {
    const [speechThresholds, learnData] = await Promise.all([
      getActiveSpeechThresholds(),
      withUser({ id: userId }, async db => {
        const [lesson, progress, profile] = await Promise.all([
          db.one<{ id: string; version: number; slug: string; title: string; duration_ms: number; media: { audio?: unknown; video?: unknown } }>(
            "select id, coalesce(published_version, version) as version, slug, title, duration_ms, media from public.lesson where slug = $1 and status = 'published'",
            [slug],
          ),
          db.one<{ position_ms: number; content_version: number | null; completed_at: string | null; step: string; listen_passes: ListenProgress["listenPasses"] }>(
            "select p.step, p.listen_passes, p.position_ms, p.content_version, p.completed_at from public.lesson_progress p join public.lesson l on l.id = p.lesson_id where l.slug = $1 and l.status = 'published' and p.user_id = $2",
            [slug, userId],
          ),
          db.one<{
            timezone: string | null;
            speak_level: string | null;
            listen_level: string | null;
            shadow_blind_require_pass: boolean | null;
            recording_retention_days: number | null;
            recording_consent_at: string | null;
          }>(
            "select timezone, speak_level, listen_level, shadow_blind_require_pass, recording_retention_days, recording_consent_at from public.profile where user_id = $1",
            [userId],
          ),
        ]);
        if (!lesson) return { kind: "not-found" as const };
        const timezone = normalizeTimezone(profile?.timezone);
        const learnerLevel: CefrLevel | null = isCefrLevel(profile?.speak_level)
          ? profile.speak_level
          : isCefrLevel(profile?.listen_level)
            ? profile.listen_level
            : null;
        const version =
          progress &&
          progress.completed_at === null &&
          progress.content_version !== null &&
          progress.content_version <= lesson.version
            ? progress.content_version
            : lesson.version;

        const [
          content,
          saved,
          first,
          summaryUsage,
          resultRows,
          recentRows,
          latestTestParts,
          latestSummary,
          speechAttemptRows,
          shadowTextPassedRow,
          shadowFullRows,
        ] = await Promise.all([
          db.one<{ payload: unknown; media: { audio?: unknown; video?: unknown } }>(
            "select c.payload, coalesce(c.media, l.media) as media from public.lesson_content c join public.lesson l on l.id = c.lesson_id where c.lesson_id = $1 and c.version = $2",
            [lesson.id, version],
          ),
          db.query<{ term: string }>(
            "select term from public.vocab_item where user_id = $1 and lesson_id = $2",
            [userId, lesson.id],
          ),
          db.one<{ self_rating: number | null }>(
            "select self_rating from public.listen_pass where user_id=$1 and lesson_id=$2 and pass=1 order by completed_at desc limit 1",
            [userId, lesson.id],
          ),
          db.one<{ count: number }>(
            "select count(*)::int as count from public.summary_attempt where user_id = $1 and (created_at at time zone $2)::date = (now() at time zone $2)::date",
            [userId, timezone],
          ),
          db.query<DbListeningResultRow>(
            `select id, attempt_no, mcq_score, gap_score, dictation_score, summary_score,
                    overall_score, error_stats, missed_segment_ids, missed_details, created_at
             from public.listening_test_result
             where user_id = $1 and lesson_id = $2
             order by attempt_no asc`,
            [userId, lesson.id],
          ),
          db.query<{ error_stats: unknown }>(
            `select error_stats from (
               select distinct on (lesson_id) lesson_id, error_stats, created_at
               from public.listening_test_result
               where user_id = $1 and lesson_id <> $2
               order by lesson_id, attempt_no desc, created_at desc
             ) recent
             order by created_at desc
             limit 5`,
            [userId, lesson.id],
          ),
          db.query<{ type: "mcq" | "gap" | "dictation"; last_at: string | Date }>(
            `select type, max(created_at) as last_at
             from public.test_attempt
             where user_id = $1 and lesson_id = $2 and type in ('mcq', 'gap', 'dictation')
             group by type`,
            [userId, lesson.id],
          ),
          db.one<{ last_at: string | Date | null }>(
            `select max(created_at) as last_at
             from public.summary_attempt
             where user_id = $1 and lesson_id = $2 and score is not null`,
            [userId, lesson.id],
          ),
          db.query<StoredAttemptRow>(
            `select id, segment_id, overall, audio_path, audio_expires_at, words, raw, created_at
             from public.speech_attempt
             where user_id = $1 and lesson_id = $2 and mode = 'repeat'
             order by created_at desc`,
            [userId, lesson.id],
          ),
          db.one<{ passed: boolean }>(
            `select exists(
               select 1 from public.speech_attempt
               where user_id = $1 and lesson_id = $2 and mode = 'shadow_text' and overall >= $3
             ) as passed`,
            [userId, lesson.id, SHADOW_PASS_SCORE],
          ),
          db.query<{ overall: number | string }>(
            `select overall
             from public.speech_attempt
             where user_id = $1 and lesson_id = $2 and mode = 'shadow_passage' and overall is not null
             order by created_at asc`,
            [userId, lesson.id],
          ),
        ]);

        const segments = segmentsFromPayload(content?.payload);
        if (!lesson || !segments || typeof content?.media?.audio !== "string") {
          return { kind: "not-found" as const };
        }
        let audioUrl: string;
        try {
          audioUrl = lessonMediaUrl(content!.media.audio as string);
        } catch {
          return { kind: "not-found" as const };
        }
        let videoUrl: string | null = null;
        if (typeof content?.media?.video === "string" && content.media.video.trim()) {
          try {
            videoUrl = lessonMediaUrl(content.media.video);
          } catch {
            videoUrl = null;
          }
        }

        const previousSpeechScores: Record<string, number> = {};
        for (const row of speechAttemptRows) {
          if (!row.segment_id) continue;
          const overall = toNumber(row.overall);
          if (overall === null) continue;
          const key = speechItemKey(row.segment_id, row.raw);
          if (previousSpeechScores[key] === undefined) {
            previousSpeechScores[key] = overall;
          }
        }
        const savedSpeechRecordings = groupSavedRecordingsByItemKey(userId, speechAttemptRows);

        const snapshots = resultRows.map(mapResultRow);
        const history = summarizeAttemptHistory(snapshots);
        const cutoffMs = history.latest ? toTimestampMs(history.latest.createdAt) : null;

        const partTimes = new Map<ListeningPartKey, number>();
        for (const row of latestTestParts) {
          const ms = toTimestampMs(row.last_at);
          if (ms !== null) partTimes.set(row.type, ms);
        }
        const summaryMs = toTimestampMs(latestSummary?.last_at);
        if (summaryMs !== null) partTimes.set("summary", summaryMs);

        const pendingParts: ListeningPartKey[] = (
          ["mcq", "gap", "dictation", "summary"] as const
        ).filter(part => {
          const ts = partTimes.get(part);
          if (ts === undefined) return false;
          return cutoffMs === null ? true : ts > cutoffMs;
        });

        const recentStats = recentRows.map(r => normalizeErrorStats(r.error_stats));
        const comparison = history.latest
          ? compareWithRecentLessons(history.latest.errorStats, recentStats)
          : { recentLessonCount: recentStats.length, items: [] };
        const missedSentences = history.latest
          ? hydrateMissedSentences(history.latest.missedDetails, segments.segments)
          : [];

        const listeningResult: ListeningResultPayload = {
          latest: history.latest,
          first: history.first,
          best: history.best,
          totalAttempts: history.totalAttempts,
          recentLessonCount: comparison.recentLessonCount,
          recentComparison: comparison.items,
          missedSentences,
          pendingParts,
        };

        const q = mainIdeaFrom((content?.payload as { tests?: unknown } | undefined)?.tests);
        const summaryRemainingToday = Math.max(0, SUMMARY_DAILY_LIMIT - (summaryUsage?.count ?? 0));

        return {
          kind: "ok" as const,
          progress: {
            step: progress?.step === "test" ? ("test" as const) : ("listen" as const),
            listenPasses: progress?.listen_passes ?? 0,
          },
          mainIdea: q ? { question: q.question, options: q.options } : null,
          mcq: publicMcqFrom(content?.payload),
          gaps: publicGapsFrom(content?.payload),
          dictation: publicDictationFrom(content?.payload),
          summary: publicSummaryFrom(content?.payload),
          summaryRemainingToday,
          firstRating: first?.self_rating ?? null,
          listeningResult,
          shadowSegmentIds: extractShadowSegmentIds(content?.payload),
          shadowPassages: extractShadowPassages(content?.payload),
          learnerLevel,
          previousSpeechScores,
          savedSpeechRecordings,
          hasPassedShadowText: Boolean(shadowTextPassedRow?.passed),
          shadowBlindRequirePass: profile?.shadow_blind_require_pass ?? true,
          recordingRetentionDays: parseRetentionDays(profile?.recording_retention_days) ?? 30,
          needsRecordingConsent: profile?.recording_consent_at == null,
          shadowFullHistory: buildShadowFullHistory(
            shadowFullRows
              .map((r) => toNumber(r.overall))
              .filter((n): n is number => n !== null),
          ),
          lesson: {
            slug: lesson.slug,
            title: lesson.title,
            durationMs: lesson.duration_ms,
            audioUrl,
            videoUrl,
            ...segments,
          },
          positionMs: progress?.position_ms ?? 0,
          version,
          vocab: sortCards(
            vocabFromPayload(content?.payload),
            segments.segments.map(s => s.id),
          ),
          savedTerms: saved.map(v => v.term),
          hasProgress: progress !== null,
        };
      }),
    ]);

    if (learnData.kind !== "ok") return learnData;
    return {
      ...learnData,
      speechThresholds,
    };
  } catch {
    return { kind: "error" };
  }
}
