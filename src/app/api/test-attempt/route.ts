import { readLimited } from "../../../lib/http/read-limited";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { segmentsFromPayload } from "../../../features/player/controls";
import {
  fullMcqFrom,
  gradeMcq,
  isValidLessonSlug,
  parseMcqAttemptBody,
  type StoredMcqAnswers,
} from "../../../features/tests/mcq";
import {
  fullGapsFrom,
  gradeGaps,
  parseGapAttemptBody,
  type StoredGapAnswers,
} from "../../../features/tests/gaps";
import {
  gradeDictation,
  parseDictationAttemptBody,
  publicDictationFrom,
  type StoredDictationAnswers,
} from "../../../features/tests/dictation";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new Response(null, { status, headers });

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return reply(403);

  const user = await getCurrentUser();
  if (!user) return reply(401);

  const text = await readLimited(request, 8192);
  if (text === null) return reply(413);

  const body =
    parseMcqAttemptBody(text) ?? parseGapAttemptBody(text) ?? parseDictationAttemptBody(text);
  if (!body) {
    try {
      const value: unknown = JSON.parse(text);
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        "slug" in value &&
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

      if (body.type === "mcq") {
        const questions = fullMcqFrom(content.payload);
        if (questions.length === 0) return reply(404);

        const answerKeys = Object.keys(body.answers);
        if (
          answerKeys.length !== questions.length ||
          questions.some((q) => !Object.prototype.hasOwnProperty.call(body.answers, q.id))
        ) {
          return reply(400);
        }

        const segments = segmentsFromPayload(content.payload)?.segments ?? [];
        const result = gradeMcq(questions, body.answers, segments);

        const stored: StoredMcqAnswers = {
          version: pinnedVersion,
          practiceMode: body.practiceMode,
          items: result.results.map((r) => ({
            id: r.id,
            selected: r.selected,
            correct: r.correct,
            segmentId: r.segmentId,
          })),
        };

        await db.query(
          "insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'mcq', $3::jsonb, $4)",
          [user.id, lesson.id, JSON.stringify(stored), result.score],
        );

        return Response.json(result, { status: 200, headers });
      }

      if (body.type === "dictation") {
        const segments = segmentsFromPayload(content.payload)?.segments ?? [];
        const segIds = new Set(segments.map((s) => s.id));
        const items = publicDictationFrom(content.payload).filter((item) =>
          segIds.has(item.segmentId),
        );
        if (items.length === 0) return reply(404);

        const answerKeys = Object.keys(body.answers);
        if (
          answerKeys.length !== items.length ||
          items.some((item) => !Object.prototype.hasOwnProperty.call(body.answers, item.id))
        ) {
          return reply(400);
        }

        const result = gradeDictation(items, segments, body.answers);

        const stored: StoredDictationAnswers = {
          version: pinnedVersion,
          items: result.results.map((r) => ({
            id: r.id,
            segmentId: r.segmentId,
            input: r.input,
            score: r.score,
            correctCount: r.correctCount,
            totalRefWords: r.totalRefWords,
            totalInputWords: r.totalInputWords,
            errors: r.errors.map((e) => ({
              kind: e.kind,
              expected: e.expected,
              actual: e.actual,
              refIndex: e.refIndex,
              startMs: e.startMs,
              endMs: e.endMs,
            })),
          })),
          byKind: result.byKind,
        };

        await db.query(
          "insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'dictation', $3::jsonb, $4)",
          [user.id, lesson.id, JSON.stringify(stored), result.score],
        );

        return Response.json(result, { status: 200, headers });
      }

      const gaps = fullGapsFrom(content.payload);
      if (gaps.length === 0) return reply(404);

      const answerKeys = Object.keys(body.answers);
      if (
        answerKeys.length !== gaps.length ||
        gaps.some((g) => !Object.prototype.hasOwnProperty.call(body.answers, g.id))
      ) {
        return reply(400);
      }

      const result = gradeGaps(gaps, body.answers);

      const stored: StoredGapAnswers = {
        version: pinnedVersion,
        items: result.results.map((r) => ({
          id: r.id,
          segmentId: r.segmentId,
          kind: r.kind,
          group: r.group,
          input: r.input,
          status: r.status,
        })),
        byGroup: result.byGroup,
      };

      await db.query(
        "insert into public.test_attempt (user_id, lesson_id, type, answers, score) values ($1, $2, 'gap', $3::jsonb, $4)",
        [user.id, lesson.id, JSON.stringify(stored), result.score],
      );

      return Response.json(result, { status: 200, headers });
    });
  } catch {
    return reply(500);
  }
}
