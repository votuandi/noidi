import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { readLimited } from "../../../lib/http/read-limited";
import { segmentsFromPayload } from "../../../features/player/controls";
import {
  getActiveSummaryLlmConfig,
  recordSummaryGradeLog,
} from "../../../features/admin/ai-settings";
import { createInFlightCoordinator } from "../../../features/vocab/lookup-provider";
import {
  fullSummaryFrom,
  gradeSummaryWithLlm,
  parseSummaryGradeBody,
  SUMMARY_DAILY_LIMIT,
  type SummaryFull,
} from "../../../features/tests/summary";

const HEADERS = { "Cache-Control": "no-store" };
const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
const MAX_BODY_BYTES = 8192;

const coordinator = createInFlightCoordinator(1);

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

function normalizeTimezone(tz: string | null | undefined): string {
  const candidate = tz?.trim();
  if (!candidate) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);

  const rawBody = await readLimited(request, MAX_BODY_BYTES);
  if (rawBody === null) return emptyReply(413);

  const parsed = parseSummaryGradeBody(rawBody);
  if (!parsed.ok) {
    if (parsed.code === "bad_slug") return emptyReply(404);
    if (parsed.code === "too_short") {
      return jsonReply(
        {
          code: "too_short",
          message:
            "Bài tóm tắt cần ít nhất 10 từ để AI có đủ nội dung chấm. Hãy viết thêm vài ý chính bạn nghe được nhé.",
          wordCount: parsed.wordCount,
        },
        400,
      );
    }
    if (parsed.code === "too_long") {
      return jsonReply(
        {
          code: "too_long",
          message:
            "Bài tóm tắt tối đa 400 từ (3.000 ký tự). Hãy rút gọn lại các ý chính nhé.",
          wordCount: parsed.wordCount,
        },
        400,
      );
    }
    return jsonReply(
      { code: "invalid", message: "Dữ liệu gửi lên không hợp lệ." },
      400,
    );
  }

  const body = parsed.value;
  const runResult = await coordinator.run(user.id, randomUUID(), async () => {
    let preflight:
      | {
          kind: "ok";
          lessonId: string;
          summary: SummaryFull;
          transcript: string;
          timezone: string;
        }
      | { kind: "response"; response: Response };

    try {
      preflight = await withUser(user, async (db) => {
        const lesson = await db.one<{ id: string; published: number }>(
          "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'",
          [body.slug],
        );
        if (!lesson) return { kind: "response" as const, response: emptyReply(404) };
        if (body.version > lesson.published) {
          return {
            kind: "response" as const,
            response: jsonReply(
              { code: "invalid", message: "Phiên bản bài học không hợp lệ." },
              400,
            ),
          };
        }

        const progress = await db.one<{
          content_version: number | null;
          completed_at: string | null;
        }>(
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
        if (!content) {
          return {
            kind: "response" as const,
            response: jsonReply(
              { code: "invalid", message: "Không tìm thấy nội dung bài học." },
              400,
            ),
          };
        }

        const summary = fullSummaryFrom(content.payload);
        if (!summary) return { kind: "response" as const, response: emptyReply(404) };

        const segments = segmentsFromPayload(content.payload)?.segments ?? [];
        const transcript = segments.map((s) => s.text).join(" ");

        const profile = await db.one<{ timezone: string | null }>(
          "select timezone from public.profile where user_id = $1",
          [user.id],
        );
        const timezone = normalizeTimezone(profile?.timezone);

        const usage = await db.one<{ count: number }>(
          "select count(*)::int as count from public.summary_attempt where user_id = $1 and (created_at at time zone $2)::date = (now() at time zone $2)::date",
          [user.id, timezone],
        );
        const usedToday = usage?.count ?? 0;
        if (usedToday >= SUMMARY_DAILY_LIMIT) {
          return {
            kind: "response" as const,
            response: jsonReply(
              {
                code: "daily_limit",
                message:
                  "Bạn đã dùng hết 10 lượt chấm tóm tắt hôm nay. Quay lại vào ngày mai nhé.",
                remainingToday: 0,
              },
              429,
            ),
          };
        }

        return {
          kind: "ok" as const,
          lessonId: lesson.id,
          summary,
          transcript,
          timezone,
        };
      });
    } catch {
      return emptyReply(500);
    }

    if (preflight.kind === "response") {
      return preflight.response;
    }

    const activeConfig = await getActiveSummaryLlmConfig();
    const graded = await gradeSummaryWithLlm({
      summary: preflight.summary,
      transcript: preflight.transcript,
      lang: body.lang,
      text: body.text,
      provider: activeConfig?.provider,
      model: activeConfig?.model,
    });

    if (graded.ok) {
      await recordSummaryGradeLog({
        provider: graded.provider ?? activeConfig?.provider ?? "anthropic",
        model: graded.modelName ?? activeConfig?.model ?? graded.model,
        status: "ok",
        latencyMs: graded.latencyMs,
        attempts: graded.attempts,
      });
    } else {
      await recordSummaryGradeLog({
        provider: graded.provider ?? activeConfig?.provider ?? "anthropic",
        model: graded.model ?? activeConfig?.model ?? "unknown",
        status: graded.errorKind ?? (graded.code === "unavailable" ? "unavailable" : "upstream_error"),
        latencyMs: graded.latencyMs ?? 0,
        attempts: graded.attempts,
      });
      const status = graded.code === "unavailable" ? 503 : 502;
      return jsonReply({ code: graded.code, message: graded.message }, status);
    }

    try {
      return await withUser(user, async (db) => {
        const usage = await db.one<{ count: number }>(
          "select count(*)::int as count from public.summary_attempt where user_id = $1 and (created_at at time zone $2)::date = (now() at time zone $2)::date",
          [user.id, preflight.timezone],
        );
        const usedToday = usage?.count ?? 0;
        if (usedToday >= SUMMARY_DAILY_LIMIT) {
          return jsonReply(
            {
              code: "daily_limit",
              message:
                "Bạn đã dùng hết 10 lượt chấm tóm tắt hôm nay. Quay lại vào ngày mai nhé.",
              remainingToday: 0,
            },
            429,
          );
        }

        await db.query(
          "insert into public.summary_attempt (user_id, lesson_id, text, lang, score, rubric, feedback, model) values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)",
          [
            user.id,
            preflight.lessonId,
            body.text,
            body.lang,
            graded.score,
            JSON.stringify(graded.rubric),
            JSON.stringify(graded.feedback),
            graded.model,
          ],
        );

        return jsonReply(
          {
            score: graded.score,
            rubric: graded.rubric,
            feedback: graded.feedback,
            sample: preflight.summary.sample,
            model: graded.model,
            remainingToday: Math.max(0, SUMMARY_DAILY_LIMIT - (usedToday + 1)),
          },
          200,
        );
      });
    } catch {
      return emptyReply(500);
    }
  });

  if (runResult.status === "rate_limited") {
    return jsonReply(
      {
        code: "in_flight",
        message: "Bài trước của bạn đang được chấm. Chờ một chút rồi thử lại nhé.",
      },
      429,
    );
  }

  return runResult.value;
}
