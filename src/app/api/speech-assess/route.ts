import { randomUUID } from "node:crypto";
import { segmentsFromPayload } from "../../../features/player/controls";
import { createInFlightCoordinator } from "../../../features/vocab/lookup-provider";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { withUser } from "../../../lib/db";
import { createServerScoringAdapter, ScoringError } from "../../../lib/scoring";
import { DEFAULT_ASSESS_TIMEOUT_MS } from "../../../lib/scoring/azure";
import {
  buildSpeechQuota,
  DEFAULT_TIMEZONE,
  getActiveSpeechConfig,
  getLocalDateString,
  getUserSpeechQuota,
  recordSpeechUsage,
  type SpeechUsageStatus,
} from "../../../lib/scoring/quota";
import { verifySpeechToken } from "../../../lib/scoring/token";
import { MAX_ASSESS_WAV_BYTES, parseWavInfo } from "../../../lib/scoring/wav";

const HEADERS = { "Cache-Control": "no-store" };
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEGMENT_ID_PATTERN = /^s[1-9][0-9]*$/;
const MAX_REFERENCE_TEXT_LEN = 500;
const MAX_SLUG_LEN = 80;

const coordinator = createInFlightCoordinator(1);

type PersistRequest = {
  lessonSlug: string;
  segmentId: string;
  mode: "repeat";
  chunkIndex: number | null;
  chunkTotal: number | null;
};

function parseOptionalInt(raw: FormDataEntryValue | null, min: number): number | null | "invalid" {
  if (raw === null) return null;
  if (typeof raw !== "string") return "invalid";
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < min) return "invalid";
  return value;
}

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);

  const token = extractBearerToken(request);
  if (!token) {
    return jsonReply(
      { code: "unauthorized", message: "Thiếu mã phiên chấm phát âm." },
      401,
    );
  }

  const verified = verifySpeechToken(token, user.id);
  if (!verified.ok) {
    return jsonReply(
      {
        code: "unauthorized",
        message:
          verified.reason === "expired"
            ? "Mã phiên chấm phát âm đã hết hạn. Vui lòng thử lại."
            : "Mã phiên chấm phát âm không hợp lệ.",
      },
      401,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonReply(
      { code: "invalid", message: "Dữ liệu gửi lên phải là multipart/form-data." },
      400,
    );
  }

  const rawText = formData.get("referenceText");
  const referenceText = typeof rawText === "string" ? rawText.trim() : "";
  if (referenceText.length < 1 || referenceText.length > MAX_REFERENCE_TEXT_LEN) {
    return jsonReply(
      {
        code: "invalid",
        message: `Câu tham chiếu phải dài từ 1 đến ${MAX_REFERENCE_TEXT_LEN} ký tự.`,
      },
      400,
    );
  }

  const rawLocale = formData.get("locale");
  const locale =
    typeof rawLocale === "string" && rawLocale.trim().length > 0 ? rawLocale.trim() : "en-US";
  if (!LOCALE_PATTERN.test(locale)) {
    return jsonReply({ code: "invalid", message: "Mã ngôn ngữ (locale) không hợp lệ." }, 400);
  }

  const rawPersist = formData.get("persist");
  const persistFlag =
    rawPersist === null || (typeof rawPersist === "string" && rawPersist.trim() === "")
      ? "0"
      : typeof rawPersist === "string"
        ? rawPersist.trim()
        : null;
  if (persistFlag !== "0" && persistFlag !== "1") {
    return jsonReply({ code: "invalid", message: "Tham số persist không hợp lệ." }, 400);
  }

  let persistReq: PersistRequest | null = null;
  if (persistFlag === "1") {
    const rawSlug = formData.get("lessonSlug");
    const lessonSlug = typeof rawSlug === "string" ? rawSlug.trim() : "";
    const rawSegmentId = formData.get("segmentId");
    const segmentId = typeof rawSegmentId === "string" ? rawSegmentId.trim() : "";
    const rawMode = formData.get("mode");
    const mode = typeof rawMode === "string" ? rawMode.trim() : "";

    if (
      lessonSlug.length === 0 ||
      lessonSlug.length > MAX_SLUG_LEN ||
      !SLUG_PATTERN.test(lessonSlug)
    ) {
      return jsonReply({ code: "invalid", message: "Mã bài học không hợp lệ." }, 400);
    }
    if (!SEGMENT_ID_PATTERN.test(segmentId)) {
      return jsonReply({ code: "invalid", message: "Mã câu không hợp lệ." }, 400);
    }
    if (mode !== "repeat") {
      return jsonReply({ code: "invalid", message: "Chế độ luyện không hợp lệ." }, 400);
    }

    const chunkIndex = parseOptionalInt(formData.get("chunkIndex"), 0);
    const chunkTotal = parseOptionalInt(formData.get("chunkTotal"), 1);
    if (chunkIndex === "invalid" || chunkTotal === "invalid") {
      return jsonReply({ code: "invalid", message: "Thông tin cụm câu không hợp lệ." }, 400);
    }

    persistReq = {
      lessonSlug,
      segmentId,
      mode: "repeat",
      chunkIndex,
      chunkTotal,
    };
  }

  const audioField = formData.get("audio");
  if (!(audioField instanceof Blob)) {
    return jsonReply({ code: "invalid_audio", message: "Thiếu tệp âm thanh WAV." }, 400);
  }

  if (audioField.size > MAX_ASSESS_WAV_BYTES) {
    return jsonReply(
      { code: "invalid_audio", message: "Tệp âm thanh vượt quá giới hạn 2 MB." },
      413,
    );
  }

  const audioBytes = new Uint8Array(await audioField.arrayBuffer());
  let wavInfo: ReturnType<typeof parseWavInfo>;
  try {
    wavInfo = parseWavInfo(audioBytes);
  } catch (err) {
    if (err instanceof ScoringError) {
      return jsonReply(
        { code: "invalid_audio", message: err.message },
        err.status === 413 ? 413 : 400,
      );
    }
    return jsonReply({ code: "invalid_audio", message: "Tệp WAV không hợp lệ." }, 400);
  }

  const runResult = await coordinator.run(user.id, randomUUID(), async () => {
    let persistedLessonId: string | null = null;
    if (persistReq) {
      const check = await withUser(user, async (db) => {
        const lesson = await db.one<{ id: string; published: number }>(
          "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'",
          [persistReq.lessonSlug],
        );
        if (!lesson) return { kind: "not_found" as const };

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
            : lesson.published;

        const content = await db.one<{ payload: unknown }>(
          "select payload from public.lesson_content where lesson_id = $1 and version = $2",
          [lesson.id, pinnedVersion],
        );
        const parsed = segmentsFromPayload(content?.payload);
        const hasSegment = parsed?.segments.some((s) => s.id === persistReq.segmentId) ?? false;
        if (!hasSegment) return { kind: "invalid_segment" as const };
        return { kind: "ok" as const, lessonId: lesson.id };
      });

      if (check.kind === "not_found") {
        return jsonReply({ code: "not_found", message: "Không tìm thấy bài học." }, 404);
      }
      if (check.kind === "invalid_segment") {
        return jsonReply(
          { code: "invalid", message: "Câu không thuộc bài học này." },
          400,
        );
      }
      persistedLessonId = check.lessonId;
    }

    let timezone = DEFAULT_TIMEZONE;
    try {
      const profile = await withUser(user, (db) =>
        db.one<{ timezone: string | null }>(
          "select timezone from public.profile where user_id = $1",
          [user.id],
        ),
      );
      if (profile?.timezone?.trim()) {
        timezone = profile.timezone.trim();
      }
    } catch {
      // Fallback Asia/Ho_Chi_Minh
    }

    const config = await getActiveSpeechConfig();
    const usageDate = getLocalDateString(timezone);
    const quota = await getUserSpeechQuota(user.id, timezone, config.dailyLimitSeconds);

    if (
      quota.exceeded ||
      config.dailyLimitSeconds <= 0 ||
      quota.usedSeconds + wavInfo.audioSeconds > config.dailyLimitSeconds
    ) {
      return jsonReply(
        {
          code: "quota_exceeded",
          message:
            "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn vẫn có thể nghe và ghi âm bình thường.",
          quota: {
            ...quota,
            exceeded: true,
          },
        },
        429,
      );
    }

    let adapter: ReturnType<typeof createServerScoringAdapter>;
    try {
      adapter = createServerScoringAdapter(config.provider);
    } catch (err) {
      await recordSpeechUsage({
        userId: user.id,
        usageDate,
        provider: config.provider,
        audioSeconds: wavInfo.audioSeconds,
        latencyMs: null,
        status: "unavailable",
      }).catch(() => undefined);

      return jsonReply(
        {
          code: "unavailable",
          message:
            err instanceof ScoringError
              ? err.message
              : "Dịch vụ chấm phát âm hiện chưa sẵn sàng.",
        },
        503,
      );
    }

    const startedAt = Date.now();
    let result: Awaited<ReturnType<typeof adapter.assess>>;
    try {
      result = await adapter.assess(audioBytes, referenceText, locale, {
        timeoutMs: DEFAULT_ASSESS_TIMEOUT_MS,
      });
    } catch (err) {
      const elapsed = Math.max(0, Date.now() - startedAt);
      let usageStatus: SpeechUsageStatus = "upstream_error";
      let httpStatus = 502;
      let code = "provider_error";
      let message = "Không thể chấm phát âm lúc này. Bản ghi vẫn được giữ — hãy bấm Chấm lại.";

      if (err instanceof ScoringError) {
        message = err.message;
        code = err.code;
        if (err.code === "timeout") {
          usageStatus = "timeout";
          httpStatus = 504;
        } else if (err.code === "unavailable") {
          usageStatus = "unavailable";
          httpStatus = 503;
        } else if (err.code === "invalid_audio") {
          usageStatus = "invalid_audio";
          httpStatus = 400;
        } else {
          usageStatus = "upstream_error";
          httpStatus = err.status ?? 502;
        }
      }

      await recordSpeechUsage({
        userId: user.id,
        usageDate,
        provider: config.provider,
        audioSeconds: wavInfo.audioSeconds,
        latencyMs: elapsed,
        status: usageStatus,
      }).catch(() => undefined);

      return jsonReply({ code, message }, httpStatus);
    }

    await recordSpeechUsage({
      userId: user.id,
      usageDate,
      provider: config.provider,
      audioSeconds: wavInfo.audioSeconds,
      latencyMs: result.latencyMs,
      status: "ok",
    });

    const updatedQuota = buildSpeechQuota(
      quota.usedSeconds + wavInfo.audioSeconds,
      config.dailyLimitSeconds,
    );

    if (persistReq && persistedLessonId) {
      const rawMeta: Record<string, unknown> = {
        provider: result.provider,
        locale: result.locale,
        referenceText: result.referenceText,
        latencyMs: result.latencyMs,
        audioSeconds: result.audioSeconds,
      };
      if (persistReq.chunkIndex !== null) rawMeta.chunkIndex = persistReq.chunkIndex;
      if (persistReq.chunkTotal !== null) rawMeta.chunkTotal = persistReq.chunkTotal;

      try {
        const inserted = await withUser(user, (db) =>
          db.one<{ id: string }>(
            `insert into public.speech_attempt (
               user_id, lesson_id, segment_id, mode, audio_path,
               overall, accuracy, fluency, completeness, prosody,
               words, raw
             ) values ($1, $2, $3, $4, null, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
             returning id`,
            [
              user.id,
              persistedLessonId,
              persistReq.segmentId,
              persistReq.mode,
              result.overall,
              result.accuracy,
              result.fluency,
              result.completeness,
              result.prosody,
              JSON.stringify(result.words),
              JSON.stringify(rawMeta),
            ],
          ),
        );

        const attemptId = inserted?.id;
        return jsonReply(
          {
            result: attemptId ? { ...result, attemptId } : result,
            quota: updatedQuota,
            ...(attemptId ? { attemptId } : {}),
          },
          200,
        );
      } catch {
        return jsonReply(
          {
            code: "provider_error",
            message: "Không thể lưu kết quả chấm phát âm lúc này. Hãy bấm Chấm lại.",
          },
          500,
        );
      }
    }

    return jsonReply({ result, quota: updatedQuota }, 200);
  });

  if (runResult.status === "rate_limited") {
    return jsonReply(
      {
        code: "rate_limited",
        message: "Đang có một lượt chấm phát âm khác đang xử lý. Vui lòng đợi vài giây.",
      },
      429,
    );
  }

  return runResult.value;
}
