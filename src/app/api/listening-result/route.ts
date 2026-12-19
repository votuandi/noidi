import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { readLimited } from "../../../lib/http/read-limited";
import { segmentsFromPayload } from "../../../features/player/controls";
import type { StoredDictationAnswers } from "../../../features/tests/dictation";
import type { StoredGapAnswers } from "../../../features/tests/gaps";
import { isValidLessonSlug, type StoredMcqAnswers } from "../../../features/tests/mcq";
import {
  aggregateListeningErrors,
  compareWithRecentLessons,
  computeWeightedListeningScore,
  extractMissedSentences,
  hydrateMissedSentences,
  normalizeErrorStats,
  normalizeMissedDetails,
  parseListeningResultBody,
  summarizeAttemptHistory,
  type ListeningPartScores,
  type ListeningResultPayload,
  type ListeningResultSnapshot,
} from "../../../features/tests/results";

const NO_STORE = { "Cache-Control": "no-store" };
const reply = (status: number) => new Response(null, { status, headers: NO_STORE });
const replyJson = (status: number, body: unknown) =>
  Response.json(body, { status, headers: NO_STORE });

type DbResultRow = {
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

type DbTestAttemptRow = {
  type: "mcq" | "gap" | "dictation";
  answers: unknown;
  score: number | string | null;
  created_at: string | Date;
};

type DbSummaryAttemptRow = {
  score: number | string | null;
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

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function rowToSnapshot(row: DbResultRow): ListeningResultSnapshot {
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

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "23505"
  );
}

function asStoredMcq(raw: unknown): StoredMcqAnswers | null {
  if (typeof raw !== "object" || raw === null || !("items" in raw) || !Array.isArray(raw.items)) {
    return null;
  }
  return raw as StoredMcqAnswers;
}

function asStoredGap(raw: unknown): StoredGapAnswers | null {
  if (typeof raw !== "object" || raw === null || !("items" in raw) || !Array.isArray(raw.items)) {
    return null;
  }
  return raw as StoredGapAnswers;
}

function asStoredDictation(raw: unknown): StoredDictationAnswers | null {
  if (typeof raw !== "object" || raw === null || !("items" in raw) || !Array.isArray(raw.items)) {
    return null;
  }
  return raw as StoredDictationAnswers;
}

const SELECT_HISTORY_SQL = `
  select id, attempt_no, mcq_score, gap_score, dictation_score, summary_score,
         overall_score, error_stats, missed_segment_ids, missed_details, created_at
  from public.listening_test_result
  where user_id = $1 and lesson_id = $2
  order by attempt_no asc
`;

const SELECT_RECENT_SQL = `
  select error_stats from (
    select distinct on (lesson_id) lesson_id, error_stats, created_at
    from public.listening_test_result
    where user_id = $1 and lesson_id <> $2
    order by lesson_id, attempt_no desc, created_at desc
  ) recent
  order by created_at desc
  limit 5
`;

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);

  const user = await getCurrentUser();
  if (!user) return reply(401);

  const text = await readLimited(request, 4096);
  if (text === null) return reply(413);

  const body = parseListeningResultBody(text);
  if (!body) {
    try {
      const value: unknown = JSON.parse(text);
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).length === 2 &&
        "slug" in value &&
        "version" in value &&
        typeof value.slug === "string" &&
        !isValidLessonSlug(value.slug)
      ) {
        return reply(404);
      }
    } catch {
      /* Invalid JSON. */
    }
    return reply(400);
  }

  try {
    return await withUser(user, async (db) => {
      const lesson = await db.one<{ id: string; published: number }>(
        "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'",
        [body.slug],
      );
      if (!lesson) return reply(404);
      if (body.version > lesson.published) return reply(400);

      const progress = await db.one<{ content_version: number | null; completed_at: string | null }>(
        "select content_version, completed_at from public.lesson_progress where user_id = $1 and lesson_id = $2",
        [user.id, lesson.id],
      );
      const pinnedVersion =
        progress &&
        progress.completed_at === null &&
        progress.content_version !== null &&
        progress.content_version <= lesson.published
          ? progress.content_version
          : body.version;

      const content = await db.one<{ payload: unknown }>(
        "select payload from public.lesson_content where lesson_id = $1 and version = $2",
        [lesson.id, pinnedVersion],
      );
      if (!content) return reply(400);

      const segments = segmentsFromPayload(content.payload)?.segments ?? [];
      const validSegmentIds = segments.map((s) => s.id);

      const existingRows = await db.query<DbResultRow>(SELECT_HISTORY_SQL, [user.id, lesson.id]);
      let snapshots = existingRows.map(rowToSnapshot);
      const latestExisting = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
      const cutoff = latestExisting ? latestExisting.createdAt : null;

      const [testRows, summaryRow] = await Promise.all([
        cutoff
          ? db.query<DbTestAttemptRow>(
              `select distinct on (type) type, answers, score, created_at
               from public.test_attempt
               where user_id = $1 and lesson_id = $2 and type in ('mcq', 'gap', 'dictation') and created_at > $3
               order by type, created_at desc`,
              [user.id, lesson.id, cutoff],
            )
          : db.query<DbTestAttemptRow>(
              `select distinct on (type) type, answers, score, created_at
               from public.test_attempt
               where user_id = $1 and lesson_id = $2 and type in ('mcq', 'gap', 'dictation')
               order by type, created_at desc`,
              [user.id, lesson.id],
            ),
        cutoff
          ? db.one<DbSummaryAttemptRow>(
              `select score, created_at
               from public.summary_attempt
               where user_id = $1 and lesson_id = $2 and score is not null and created_at > $3
               order by created_at desc
               limit 1`,
              [user.id, lesson.id, cutoff],
            )
          : db.one<DbSummaryAttemptRow>(
              `select score, created_at
               from public.summary_attempt
               where user_id = $1 and lesson_id = $2 and score is not null
               order by created_at desc
               limit 1`,
              [user.id, lesson.id],
            ),
      ]);

      const mcqRow = testRows.find((r) => r.type === "mcq") ?? null;
      const gapRow = testRows.find((r) => r.type === "gap") ?? null;
      const dictationRow = testRows.find((r) => r.type === "dictation") ?? null;

      const scores: ListeningPartScores = {
        mcq: mcqRow ? toNumber(mcqRow.score) : null,
        gap: gapRow ? toNumber(gapRow.score) : null,
        dictation: dictationRow ? toNumber(dictationRow.score) : null,
        summary: summaryRow ? toNumber(summaryRow.score) : null,
      };

      const overallScore = computeWeightedListeningScore(scores);

      if (overallScore === null) {
        if (!latestExisting) {
          return replyJson(400, {
            code: "no_attempts",
            message: "Bạn cần làm ít nhất một phần trước khi xem kết quả.",
          });
        }
        // Idempotent: không có lượt nộp mới sau lần tổng kết gần nhất → giữ nguyên lịch sử
      } else {
        const mcqStored = mcqRow ? asStoredMcq(mcqRow.answers) : null;
        const gapStored = gapRow ? asStoredGap(gapRow.answers) : null;
        const dictationStored = dictationRow ? asStoredDictation(dictationRow.answers) : null;

        const errorStats = aggregateListeningErrors({
          gap: gapStored,
          dictation: dictationStored,
        });
        const missedDetails = extractMissedSentences({
          mcq: mcqStored,
          gap: gapStored,
          dictation: dictationStored,
          validSegmentIds,
          limit: 5,
        });
        const missedSegmentIds = missedDetails.map((d) => d.segmentId);
        const nextAttemptNo = (latestExisting?.attemptNo ?? 0) + 1;

        try {
          const inserted = await db.one<DbResultRow>(
            `insert into public.listening_test_result
              (user_id, lesson_id, content_version, attempt_no,
               mcq_score, gap_score, dictation_score, summary_score, overall_score,
               error_stats, missed_segment_ids, missed_details)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::text[], $12::jsonb)
             returning id, attempt_no, mcq_score, gap_score, dictation_score, summary_score,
                       overall_score, error_stats, missed_segment_ids, missed_details, created_at`,
            [
              user.id,
              lesson.id,
              pinnedVersion,
              nextAttemptNo,
              scores.mcq,
              scores.gap,
              scores.dictation,
              scores.summary,
              overallScore,
              JSON.stringify(errorStats),
              missedSegmentIds,
              JSON.stringify(missedDetails),
            ],
          );
          if (inserted) {
            snapshots = [...snapshots, rowToSnapshot(inserted)];
          }
        } catch (insertErr) {
          if (isPgUniqueViolation(insertErr)) {
            const refreshed = await db.query<DbResultRow>(SELECT_HISTORY_SQL, [user.id, lesson.id]);
            snapshots = refreshed.map(rowToSnapshot);
          } else {
            throw insertErr;
          }
        }
      }

      const history = summarizeAttemptHistory(snapshots);
      const recentRows = await db.query<{ error_stats: unknown }>(SELECT_RECENT_SQL, [
        user.id,
        lesson.id,
      ]);
      const recentStats = recentRows.map((r) => normalizeErrorStats(r.error_stats));

      const comparison = history.latest
        ? compareWithRecentLessons(history.latest.errorStats, recentStats)
        : { recentLessonCount: recentStats.length, items: [] };

      const missedSentences = history.latest
        ? hydrateMissedSentences(history.latest.missedDetails, segments)
        : [];

      const payload: ListeningResultPayload = {
        latest: history.latest,
        first: history.first,
        best: history.best,
        totalAttempts: history.totalAttempts,
        recentLessonCount: comparison.recentLessonCount,
        recentComparison: comparison.items,
        missedSentences,
        pendingParts: [],
      };

      return replyJson(200, payload);
    });
  } catch (err) {
    console.error("[api/listening-result] failed:", err);
    return reply(500);
  }
}
