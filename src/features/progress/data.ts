import "server-only";

import { withUser, type Db, type DbUser } from "../../lib/db";
import { toMatchedErrorRuleView, loadApprovedErrorRules } from "../../lib/scoring/error-rules-server";
import { normalizePhonemeToIpa } from "../../lib/scoring/phonemes";
import {
  getActiveSpeechThresholds,
  isCefrLevel,
  resolveThresholdsForLevel,
  type LevelThreshold,
  type ThresholdLevelKey,
} from "../../lib/scoring/thresholds";
import type { MatchedErrorRuleView } from "../../lib/scoring/types";
import { segmentsFromPayload } from "../player/controls";
import { normalizeErrorStats, type ListeningErrorGroup } from "../tests/results";
import {
  computeProgressSummary,
  type ProgressDailyActivityRow,
  type ProgressListeningResultRow,
  type ProgressPhonemeStatRow,
  type ProgressSpeechAttemptRow,
  type ProgressSummary,
  type ProgressTestAttemptRow,
  type TopListeningErrorSummary,
  type WeakPhonemeSummary,
} from "./metrics";

export type PhonemePracticeSentence = {
  lessonSlug: string;
  lessonTitle: string;
  segmentId: string;
  text: string;
  vi: string | null;
  lastScore: number | null;
};

export type WeakPhonemeDetail = WeakPhonemeSummary & {
  rules: MatchedErrorRuleView[];
  sentences: PhonemePracticeSentence[];
};

export type ListeningErrorDetail = TopListeningErrorSummary & {
  suggestedLesson: { slug: string; title: string } | null;
};

export type LearnerProgressData = {
  summary: ProgressSummary;
  weakPhonemeDetails: WeakPhonemeDetail[];
  listeningErrorDetails: ListeningErrorDetail[];
  speechThreshold: LevelThreshold;
  speechLevelKey: ThresholdLevelKey;
};

export type LearnerProgressResult =
  | { kind: "ok"; data: LearnerProgressData }
  | { kind: "error" };

type ProfileRow = {
  timezone: string | null;
  daily_minutes: number | null;
  speak_level: string | null;
  listen_level: string | null;
};

type DbListeningResultRow = ProgressListeningResultRow & {
  lesson_id: string;
  created_at: string | Date;
};

type DbSpeechAttemptRow = ProgressSpeechAttemptRow & {
  lesson_id: string;
  segment_id: string;
  created_at: string | Date;
};

type DbTestAttemptRow = ProgressTestAttemptRow & {
  created_at: string | Date;
};

type LessonContentJoinRow = {
  lesson_id: string;
  slug: string;
  title: string;
  payload: unknown;
};

type PublishedLessonRef = {
  id: string;
  slug: string;
  title: string;
  completed: boolean;
};

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findLowestScoreForPhoneme(words: unknown, targetIpa: string): number | null {
  if (!Array.isArray(words)) return null;
  let lowest: number | null = null;
  for (const word of words) {
    if (!isPlainObject(word) || !Array.isArray(word.phonemes)) continue;
    for (const item of word.phonemes) {
      if (!isPlainObject(item) || typeof item.phoneme !== "string") continue;
      const ipa = normalizePhonemeToIpa(item.phoneme);
      if (ipa !== targetIpa) continue;
      const score =
        typeof item.score === "number" && Number.isFinite(item.score)
          ? Math.round(item.score)
          : null;
      if (score !== null && (lowest === null || score < lowest)) {
        lowest = score;
      }
    }
  }
  return lowest;
}

function attemptContainsPhoneme(words: unknown, targetIpa: string): boolean {
  if (!Array.isArray(words)) return false;
  for (const word of words) {
    if (!isPlainObject(word) || !Array.isArray(word.phonemes)) continue;
    for (const item of word.phonemes) {
      if (!isPlainObject(item) || typeof item.phoneme !== "string") continue;
      if (normalizePhonemeToIpa(item.phoneme) === targetIpa) {
        return true;
      }
    }
  }
  return false;
}

async function fetchProgressBundleWithDb(
  db: Db,
  userId: string,
  options?: { now?: Date },
): Promise<{
  summary: ProgressSummary;
  speakLevel: string | null;
  listeningResults: DbListeningResultRow[];
  speechAttempts: DbSpeechAttemptRow[];
}> {
  const [
    profile,
    dailyActivities,
    listeningResults,
    testAttempts,
    speechAttempts,
    phonemeStats,
    completedRow,
  ] = await Promise.all([
    db.one<ProfileRow>(
      `select timezone, daily_minutes, speak_level, listen_level
       from public.profile
       where user_id = $1`,
      [userId],
    ),
    db.query<ProgressDailyActivityRow>(
      `select date::text as date, minutes, sentences_shadowed, lessons_done, commute_minutes
       from public.daily_activity
       where user_id = $1 and date >= current_date - 400
       order by date desc`,
      [userId],
    ),
    db.query<DbListeningResultRow>(
      `select lesson_id, overall_score, error_stats, created_at
       from public.listening_test_result
       where user_id = $1 and created_at >= now() - interval '64 days'
       order by created_at desc`,
      [userId],
    ),
    db.query<DbTestAttemptRow>(
      `select type, answers, created_at
       from public.test_attempt
       where user_id = $1 and type in ('gap', 'dictation') and created_at >= now() - interval '64 days'`,
      [userId],
    ),
    db.query<DbSpeechAttemptRow>(
      `select lesson_id, segment_id, overall, words, created_at
       from public.speech_attempt
       where user_id = $1 and created_at >= now() - interval '64 days'
       order by created_at desc
       limit 500`,
      [userId],
    ),
    db.query<ProgressPhonemeStatRow>(
      `select phoneme, attempts, avg_score
       from public.phoneme_stat
       where user_id = $1`,
      [userId],
    ),
    db.one<{ total: number | string }>(
      `select count(*)::int as total
       from public.lesson_progress
       where user_id = $1 and completed_at is not null`,
      [userId],
    ),
  ]);

  const summary = computeProgressSummary({
    timezone: profile?.timezone ?? null,
    dailyGoalMinutes: profile?.daily_minutes ?? null,
    lessonsDoneTotal: Number(completedRow?.total ?? 0),
    dailyActivities,
    listeningResults: listeningResults.map((row) => ({
      lesson_id: row.lesson_id,
      overall_score: row.overall_score,
      error_stats: row.error_stats,
      created_at: toIso(row.created_at),
    })),
    testAttempts: testAttempts.map((row) => ({
      type: row.type,
      answers: row.answers,
      created_at: toIso(row.created_at),
    })),
    speechAttempts: speechAttempts.map((row) => ({
      overall: row.overall,
      words: row.words,
      created_at: toIso(row.created_at),
    })),
    phonemeStats,
    now: options?.now,
  });

  return {
    summary,
    speakLevel: profile?.speak_level ?? null,
    listeningResults,
    speechAttempts,
  };
}

/**
 * Dùng chung cho trang `/progress` (qua `withUser`) và trang Admin E07-US05 (qua `system`).
 * Không tự gọi `withUser` bên trong để người gọi kiểm soát RLS/quyền truy cập.
 */
export async function fetchProgressSummaryWithDb(
  db: Db,
  userId: string,
  options?: { now?: Date },
): Promise<ProgressSummary> {
  const bundle = await fetchProgressBundleWithDb(db, userId, options);
  return bundle.summary;
}

export async function getLearnerProgress(
  user: DbUser,
  options?: { now?: Date },
): Promise<LearnerProgressResult> {
  try {
    const [dbData, approvedRules, thresholds] = await Promise.all([
      withUser(user, async (db) => {
        const bundle = await fetchProgressBundleWithDb(db, user.id, options);
        const { summary, listeningResults, speechAttempts } = bundle;

        // 1. Tải bài học + nội dung cho các câu chứa âm yếu
        const candidateByPhoneme = new Map<
          string,
          Array<{ lessonId: string; segmentId: string; lastScore: number | null }>
        >();
        const lessonIdsNeeded = new Set<string>();

        for (const weak of summary.weakPhonemes) {
          const seenKeys = new Set<string>();
          const matches: Array<{ lessonId: string; segmentId: string; lastScore: number | null }> =
            [];

          for (const attempt of speechAttempts) {
            if (matches.length >= 5) break;
            if (!attempt.lesson_id || !attempt.segment_id) continue;
            if (!attemptContainsPhoneme(attempt.words, weak.phoneme)) continue;
            const key = `${attempt.lesson_id}:${attempt.segment_id}`;
            if (seenKeys.has(key)) continue;
            seenKeys.add(key);
            lessonIdsNeeded.add(attempt.lesson_id);
            matches.push({
              lessonId: attempt.lesson_id,
              segmentId: attempt.segment_id,
              lastScore: findLowestScoreForPhoneme(attempt.words, weak.phoneme),
            });
          }
          candidateByPhoneme.set(weak.phoneme, matches);
        }

        const [lessonContents, publishedLessons] = await Promise.all([
          lessonIdsNeeded.size > 0
            ? db.query<LessonContentJoinRow>(
                `select l.id as lesson_id, l.slug, l.title, lc.payload
                 from public.lesson l
                 join public.lesson_content lc
                   on lc.lesson_id = l.id and lc.version = coalesce(l.published_version, l.version)
                 where l.id = any($1::uuid[]) and l.status = 'published'`,
                [Array.from(lessonIdsNeeded)],
              )
            : Promise.resolve([]),
          summary.topListeningErrors.length > 0
            ? db.query<PublishedLessonRef>(
                `select l.id, l.slug, l.title,
                        (lp.completed_at is not null) as completed
                 from public.lesson l
                 left join public.lesson_progress lp
                   on lp.lesson_id = l.id and lp.user_id = $1
                 where l.status = 'published'
                 order by l.created_at desc
                 limit 50`,
                [user.id],
              )
            : Promise.resolve([]),
        ]);

        const lessonMap = new Map<
          string,
          { slug: string; title: string; segments: Map<string, { text: string; vi: string | null }> }
        >();
        for (const row of lessonContents) {
          const parsed = segmentsFromPayload(row.payload);
          const segMap = new Map<string, { text: string; vi: string | null }>();
          if (parsed) {
            for (const seg of parsed.segments) {
              segMap.set(seg.id, { text: seg.text, vi: seg.vi });
            }
          }
          lessonMap.set(row.lesson_id, {
            slug: row.slug,
            title: row.title,
            segments: segMap,
          });
        }

        const sentencesByPhoneme = new Map<string, PhonemePracticeSentence[]>();
        for (const weak of summary.weakPhonemes) {
          const candidates = candidateByPhoneme.get(weak.phoneme) ?? [];
          const resolved: PhonemePracticeSentence[] = [];
          for (const item of candidates) {
            const lesson = lessonMap.get(item.lessonId);
            const seg = lesson?.segments.get(item.segmentId);
            if (!lesson || !seg) continue;
            resolved.push({
              lessonSlug: lesson.slug,
              lessonTitle: lesson.title,
              segmentId: item.segmentId,
              text: seg.text,
              vi: seg.vi,
              lastScore: item.lastScore,
            });
          }
          sentencesByPhoneme.set(weak.phoneme, resolved);
        }

        const publishedById = new Map<string, PublishedLessonRef>();
        for (const lesson of publishedLessons) {
          publishedById.set(lesson.id, lesson);
        }
        const fallbackUnfinished =
          publishedLessons.find((l) => !l.completed) ?? publishedLessons[0] ?? null;

        const suggestedByGroup = new Map<
          ListeningErrorGroup,
          { slug: string; title: string } | null
        >();
        for (const err of summary.topListeningErrors) {
          let bestLesson: PublishedLessonRef | null = null;
          let bestCount = 0;

          for (const row of listeningResults) {
            const lesson = publishedById.get(row.lesson_id);
            if (!lesson) continue;
            const stats = normalizeErrorStats(row.error_stats);
            const count = stats[err.group];
            if (count > bestCount) {
              bestCount = count;
              bestLesson = lesson;
            }
          }

          const chosen = bestLesson ?? fallbackUnfinished;
          suggestedByGroup.set(
            err.group,
            chosen ? { slug: chosen.slug, title: chosen.title } : null,
          );
        }

        return {
          summary,
          speakLevel: bundle.speakLevel,
          sentencesByPhoneme,
          suggestedByGroup,
        };
      }),
      loadApprovedErrorRules(user).catch(() => []),
      getActiveSpeechThresholds(),
    ]);

    const onlyApprovedRules = approvedRules.filter((rule) => rule.status === "approved");

    const weakPhonemeDetails: WeakPhonemeDetail[] = dbData.summary.weakPhonemes.map((weak) => {
      const matchedRules = onlyApprovedRules
        .filter((rule) =>
          rule.match.phonemes.some((p) => normalizePhonemeToIpa(p) === weak.phoneme),
        )
        .sort((a, b) => a.priority - b.priority)
        .map((rule) =>
          toMatchedErrorRuleView({
            rule,
            evidence: [],
            lowestScore: weak.avgScore,
          }),
        );

      return {
        ...weak,
        rules: matchedRules,
        sentences: dbData.sentencesByPhoneme.get(weak.phoneme) ?? [],
      };
    });

    const listeningErrorDetails: ListeningErrorDetail[] = dbData.summary.topListeningErrors.map(
      (err) => ({
        ...err,
        suggestedLesson: dbData.suggestedByGroup.get(err.group) ?? null,
      }),
    );

    const { levelKey, threshold } = resolveThresholdsForLevel(
      thresholds,
      isCefrLevel(dbData.speakLevel) ? dbData.speakLevel : null,
    );

    return {
      kind: "ok",
      data: {
        summary: dbData.summary,
        weakPhonemeDetails,
        listeningErrorDetails,
        speechThreshold: threshold,
        speechLevelKey: levelKey,
      },
    };
  } catch {
    return { kind: "error" };
  }
}
