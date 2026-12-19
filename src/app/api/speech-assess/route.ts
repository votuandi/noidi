import { randomUUID } from "node:crypto";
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
const MAX_REFERENCE_TEXT_LEN = 500;

const coordinator = createInFlightCoordinator(1);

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
    try {
      const result = await adapter.assess(audioBytes, referenceText, locale, {
        timeoutMs: DEFAULT_ASSESS_TIMEOUT_MS,
      });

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

      return jsonReply({ result, quota: updatedQuota }, 200);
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
