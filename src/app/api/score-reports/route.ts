import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { withUser } from "../../../lib/db";
import {
  extractReportPhonemes,
  parseStoredWords,
  validateCreateScoreReportInput,
} from "../../../lib/scoring/score-reports";
import {
  getActiveSpeechThresholds,
  isCefrLevel,
  resolveThresholdsForLevel,
} from "../../../lib/scoring/thresholds";

const HEADERS = { "Cache-Control": "no-store" };

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

function getPgErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

export async function POST(request: Request): Promise<Response> {
  const expectedOrigin = resolveAppOrigin(new URL(request.url).origin);
  if (expectedOrigin === null || request.headers.get("origin") !== expectedOrigin) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) {
    return jsonReply({ message: "Cần đăng nhập để gửi báo cáo." }, 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonReply({ message: "Dữ liệu gửi lên không hợp lệ." }, 400);
  }

  const parsed = validateCreateScoreReportInput(rawBody);
  if (!parsed.ok) {
    return jsonReply({ message: parsed.message }, 400);
  }

  const { attemptId, reason, note } = parsed.value;
  const thresholds = await getActiveSpeechThresholds();

  try {
    const result = await withUser(user, async (db) => {
      const attempt = await db.one<{ id: string; words: unknown; cefr?: string | null }>(
        `select a.id, a.words, l.cefr
         from public.speech_attempt a
         left join public.lesson l on l.id = a.lesson_id
         where a.id = $1 and a.user_id = $2`,
        [attemptId, user.id],
      );
      if (!attempt) {
        return { kind: "not_found" as const };
      }

      const level = isCefrLevel(attempt.cefr) ? attempt.cefr : null;
      const { threshold } = resolveThresholdsForLevel(thresholds, level);
      const phonemes = extractReportPhonemes(
        parseStoredWords(attempt.words),
        threshold.good,
      );

      const inserted = await db.one<{ id: string; created_at: string | Date }>(
        `insert into public.score_report (attempt_id, user_id, reason, note, phonemes)
         values ($1, $2, $3, $4, $5)
         returning id, created_at`,
        [attemptId, user.id, reason, note, phonemes],
      );
      if (!inserted) {
        throw new Error("score_report insert returned no row");
      }

      const createdAt =
        inserted.created_at instanceof Date
          ? inserted.created_at.toISOString()
          : String(inserted.created_at);

      return {
        kind: "created" as const,
        id: inserted.id,
        createdAt,
      };
    });

    if (result.kind === "not_found") {
      return jsonReply({ message: "Không tìm thấy lượt chấm này." }, 404);
    }

    return jsonReply(
      {
        id: result.id,
        attemptId,
        reason,
        createdAt: result.createdAt,
      },
      201,
    );
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return jsonReply(
        {
          code: "duplicate",
          message: "Bạn đã gửi báo cáo cho lượt chấm này rồi.",
        },
        409,
      );
    }
    return jsonReply(
      { message: "Không gửi được báo cáo lúc này. Thử lại sau." },
      500,
    );
  }
}
