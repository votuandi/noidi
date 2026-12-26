import { randomUUID } from "node:crypto";
import { segmentsFromPayload } from "../../../features/player/controls";
import { recordSpeechProgress } from "../../../features/progress/record";
import {
  buildShadowFullHistory,
  SHADOW_PASS_SCORE,
  summarizeShadowFullComparison,
} from "../../../features/shadowing/passages";
import { createInFlightCoordinator } from "../../../features/vocab/lookup-provider";
import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { withUser } from "../../../lib/db";
import { createServerScoringAdapter, ScoringError } from "../../../lib/scoring";
import {
  matchApprovedErrorRulesForAssessment,
  recordErrorRuleMatches,
} from "../../../lib/scoring/error-rules-server";
import {
  getActiveSpeechThresholds,
  resolveThresholdsForLevel,
  THRESHOLD_LEVEL_KEYS,
  type ThresholdLevelKey,
} from "../../../lib/scoring/thresholds";
import type {
  AssessMode,
  AssessPurpose,
  MatchedErrorRuleView,
} from "../../../lib/scoring/types";
import {
  buildSpeechQuota,
  DEFAULT_TIMEZONE,
  getActiveSpeechConfig,
  getLocalDateString,
  getUserSpeechQuota,
  recordSpeechUsage,
  type SpeechUsageStatus,
} from "../../../lib/scoring/quota";
import {
  DEFAULT_RECORDING_RETENTION_DAYS,
  decideRecordingStorage,
  normalizeRetentionDays,
  selectFirstAndBestRecordings,
  speechItemKey,
  toSavedRecordingPair,
  type StoredAttemptRow,
} from "../../../lib/scoring/recordings";
import { verifySpeechToken } from "../../../lib/scoring/token";
import { getModeAudioLimits, parseWavInfo } from "../../../lib/scoring/wav";
import { deleteObject, putObject } from "../../../lib/storage/objects";
import { recordingPath } from "../../../lib/storage/recordings";

const HEADERS = { "Cache-Control": "no-store" };
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEGMENT_ID_PATTERN = /^s[1-9][0-9]*$/;
const SHADOW_TEXT_MAX_PASSAGE_SEGMENTS = 30;
const SHADOW_PASSAGE_MAX_SEGMENTS = 120;
const MAX_PEEK_COUNT = 100;
const VALID_ASSESS_MODES = new Set<AssessMode>([
  "repeat",
  "shadow_text",
  "shadow_blind",
  "shadow_passage",
]);
const VALID_SHADOW_SPEEDS = new Set(["0.75", "0.9", "1"]);
const MAX_SLUG_LEN = 80;

const coordinator = createInFlightCoordinator(1);

type PersistRequest =
  | {
      lessonSlug: string;
      segmentId: string;
      mode: "repeat";
      chunkIndex: number | null;
      chunkTotal: number | null;
    }
  | {
      lessonSlug: string;
      segmentId: string;
      mode: "shadow_text" | "shadow_blind";
      passageIndex: number | null;
      passageSegmentIds: string[];
      speed: number | null;
      peekCount: number;
    }
  | {
      lessonSlug: string;
      segmentId: string;
      mode: "shadow_passage";
      passageSegmentIds: string[];
      speed: 1;
    };

function parsePassageSegmentIds(
  raw: FormDataEntryValue | null,
  maxSegments: number,
): string[] | null {
  if (typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > maxSegments) {
    return null;
  }
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string" || !SEGMENT_ID_PATTERN.test(item) || seen.has(item)) {
      return null;
    }
    seen.add(item);
    ids.push(item);
  }
  return ids;
}

function parseOptionalShadowSpeed(raw: FormDataEntryValue | null): number | null | "invalid" {
  if (raw === null) return null;
  if (typeof raw !== "string") return "invalid";
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (!VALID_SHADOW_SPEEDS.has(trimmed)) return "invalid";
  return Number(trimmed);
}

function parseOptionalInt(
  raw: FormDataEntryValue | null,
  min: number,
  max?: number,
): number | null | "invalid" {
  if (raw === null) return null;
  if (typeof raw !== "string") return "invalid";
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < min) return "invalid";
  if (max !== undefined && value > max) return "invalid";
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

  const rawMode = formData.get("mode");
  const modeValue =
    rawMode === null || (typeof rawMode === "string" && rawMode.trim() === "")
      ? "repeat"
      : typeof rawMode === "string"
        ? rawMode.trim()
        : null;
  if (modeValue === null || !VALID_ASSESS_MODES.has(modeValue as AssessMode)) {
    return jsonReply({ code: "invalid", message: "Chế độ luyện không hợp lệ." }, 400);
  }
  const mode = modeValue as AssessMode;
  const modeLimits = getModeAudioLimits(mode);

  const rawText = formData.get("referenceText");
  const referenceText = typeof rawText === "string" ? rawText.trim() : "";
  if (referenceText.length < 1 || referenceText.length > modeLimits.maxReferenceTextLen) {
    return jsonReply(
      {
        code: "invalid",
        message: `Câu tham chiếu phải dài từ 1 đến ${modeLimits.maxReferenceTextLen} ký tự.`,
      },
      400,
    );
  }

  let parsedPeekCount = 0;
  if (mode === "shadow_blind") {
    const peek = parseOptionalInt(formData.get("peekCount"), 0, MAX_PEEK_COUNT);
    if (peek === "invalid") {
      return jsonReply(
        { code: "invalid", message: `Số lần nhìn trộm phải là số nguyên từ 0 đến ${MAX_PEEK_COUNT}.` },
        400,
      );
    }
    parsedPeekCount = peek ?? 0;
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

  const rawPurpose = formData.get("purpose");
  const purposeValue =
    rawPurpose === null || (typeof rawPurpose === "string" && rawPurpose.trim() === "")
      ? "sentence"
      : typeof rawPurpose === "string"
        ? rawPurpose.trim()
        : null;
  if (purposeValue !== "sentence" && purposeValue !== "drill") {
    return jsonReply({ code: "invalid", message: "Mục đích chấm phát âm không hợp lệ." }, 400);
  }
  const purpose: AssessPurpose = purposeValue;

  const rawLevel = formData.get("level");
  const levelValue =
    rawLevel === null || (typeof rawLevel === "string" && rawLevel.trim() === "")
      ? "default"
      : typeof rawLevel === "string"
        ? rawLevel.trim()
        : null;
  if (
    levelValue === null ||
    !(THRESHOLD_LEVEL_KEYS as readonly string[]).includes(levelValue)
  ) {
    return jsonReply({ code: "invalid", message: "Trình độ ngưỡng chấm không hợp lệ." }, 400);
  }
  const level = levelValue as ThresholdLevelKey;

  let persistReq: PersistRequest | null = null;
  if (persistFlag === "1") {
    const rawSlug = formData.get("lessonSlug");
    const lessonSlug = typeof rawSlug === "string" ? rawSlug.trim() : "";
    const rawSegmentId = formData.get("segmentId");
    const segmentId = typeof rawSegmentId === "string" ? rawSegmentId.trim() : "";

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

    if (mode === "repeat") {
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
    } else if (mode === "shadow_passage") {
      const passageSegmentIds = parsePassageSegmentIds(
        formData.get("passageSegmentIds"),
        SHADOW_PASSAGE_MAX_SEGMENTS,
      );
      if (!passageSegmentIds || passageSegmentIds[0] !== segmentId) {
        return jsonReply(
          { code: "invalid", message: "Danh sách câu trong bài shadow không hợp lệ." },
          400,
        );
      }
      const speed = parseOptionalShadowSpeed(formData.get("speed"));
      if (speed === "invalid" || (speed !== null && speed !== 1)) {
        return jsonReply(
          { code: "invalid", message: "Shadow cả đoạn chỉ hỗ trợ tốc độ 1×." },
          400,
        );
      }

      persistReq = {
        lessonSlug,
        segmentId,
        mode: "shadow_passage",
        passageSegmentIds,
        speed: 1,
      };
    } else {
      const passageSegmentIds = parsePassageSegmentIds(
        formData.get("passageSegmentIds"),
        SHADOW_TEXT_MAX_PASSAGE_SEGMENTS,
      );
      if (!passageSegmentIds || passageSegmentIds[0] !== segmentId) {
        return jsonReply(
          { code: "invalid", message: "Danh sách câu trong đoạn shadow không hợp lệ." },
          400,
        );
      }
      const passageIndex = parseOptionalInt(formData.get("passageIndex"), 0);
      const speed = parseOptionalShadowSpeed(formData.get("speed"));
      if (passageIndex === "invalid" || speed === "invalid") {
        return jsonReply(
          { code: "invalid", message: "Thông tin đoạn shadow không hợp lệ." },
          400,
        );
      }

      persistReq = {
        lessonSlug,
        segmentId,
        mode,
        passageIndex,
        passageSegmentIds,
        speed,
        peekCount: mode === "shadow_blind" ? parsedPeekCount : 0,
      };
    }
  }

  const audioField = formData.get("audio");
  if (!(audioField instanceof Blob)) {
    return jsonReply({ code: "invalid_audio", message: "Thiếu tệp âm thanh WAV." }, 400);
  }

  if (audioField.size > modeLimits.maxBytes) {
    return jsonReply(
      {
        code: "invalid_audio",
        message: `Tệp âm thanh vượt quá giới hạn ${Math.round(modeLimits.maxBytes / (1024 * 1024))} MB.`,
      },
      413,
    );
  }

  const audioBytes = new Uint8Array(await audioField.arrayBuffer());
  let wavInfo: ReturnType<typeof parseWavInfo>;
  try {
    wavInfo = parseWavInfo(audioBytes, modeLimits);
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
        if (!parsed) return { kind: "invalid_segment" as const };
        const segmentIdSet = new Set(parsed.segments.map((s) => s.id));
        if (persistReq.mode !== "repeat") {
          const allValid = persistReq.passageSegmentIds.every((id) => segmentIdSet.has(id));
          if (!allValid) return { kind: "invalid_segment" as const };
        } else if (!segmentIdSet.has(persistReq.segmentId)) {
          return { kind: "invalid_segment" as const };
        }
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
    let retentionDays = DEFAULT_RECORDING_RETENTION_DAYS;
    let shadowBlindRequirePass = true;
    try {
      const profile = await withUser(user, (db) =>
        db.one<{
          timezone: string | null;
          recording_retention_days?: number | null;
          shadow_blind_require_pass?: boolean | null;
        }>(
          "select timezone, recording_retention_days, shadow_blind_require_pass from public.profile where user_id = $1",
          [user.id],
        ),
      );
      if (profile?.timezone?.trim()) {
        timezone = profile.timezone.trim();
      }
      if (profile && profile.recording_retention_days !== undefined && profile.recording_retention_days !== null) {
        retentionDays = normalizeRetentionDays(profile.recording_retention_days);
      }
      if (typeof profile?.shadow_blind_require_pass === "boolean") {
        shadowBlindRequirePass = profile.shadow_blind_require_pass;
      }
    } catch {
      // Fallback Asia/Ho_Chi_Minh, mặc định 30 ngày và shadow_blind_require_pass = true
    }

    if (persistReq?.mode === "shadow_blind" && persistedLessonId && shadowBlindRequirePass) {
      const gateRow = await withUser(user, (db) =>
        db.one<{ passed: boolean }>(
          `select exists(
             select 1 from public.speech_attempt
             where user_id = $1 and lesson_id = $2 and mode = 'shadow_text' and overall >= $3
           ) as passed`,
          [user.id, persistedLessonId, SHADOW_PASS_SCORE],
        ),
      );
      if (!gateRow?.passed) {
        return jsonReply(
          {
            code: "locked",
            message:
              "Chế độ Shadow không chữ đang bị khóa. Đạt ít nhất 75 điểm ở Shadow có chữ hoặc tắt khóa trong Cài đặt.",
          },
          403,
        );
      }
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
        mode,
        timeoutMs: modeLimits.timeoutMs,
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

    let matchedErrorRules: MatchedErrorRuleView[] = [];
    if (purpose === "sentence") {
      try {
        const thresholds = await getActiveSpeechThresholds();
        const { threshold } = resolveThresholdsForLevel(
          thresholds,
          level === "default" ? null : level,
        );
        matchedErrorRules = await matchApprovedErrorRulesForAssessment(user, result, {
          threshold,
          limit: 2,
        });
        if (matchedErrorRules.length > 0) {
          await recordErrorRuleMatches(matchedErrorRules.map((m) => m.ruleId)).catch(
            () => undefined,
          );
        }
      } catch {
        matchedErrorRules = [];
      }
    }

    if (persistReq && persistedLessonId) {
      const rawMeta: Record<string, unknown> = {
        provider: result.provider,
        locale: result.locale,
        referenceText: result.referenceText,
        latencyMs: result.latencyMs,
        audioSeconds: result.audioSeconds,
      };

      if (persistReq.mode === "shadow_text" || persistReq.mode === "shadow_blind") {
        rawMeta.passageSegmentIds = persistReq.passageSegmentIds;
        if (persistReq.passageIndex !== null) rawMeta.passageIndex = persistReq.passageIndex;
        if (persistReq.speed !== null) rawMeta.speed = persistReq.speed;
        if (persistReq.mode === "shadow_blind") {
          rawMeta.peekCount = persistReq.peekCount;
        }

        try {
          const inserted = await withUser(user, async (db) => {
            const row = await db.one<{ id: string }>(
              `insert into public.speech_attempt (
                 user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at,
                 overall, accuracy, fluency, completeness, prosody,
                 words, raw
               ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb)
               returning id`,
              [
                user.id,
                persistedLessonId,
                persistReq.segmentId,
                persistReq.mode,
                null,
                null,
                result.overall,
                result.accuracy,
                result.fluency,
                result.completeness,
                result.prosody,
                JSON.stringify(result.words),
                JSON.stringify(rawMeta),
              ],
            );
            await recordSpeechProgress(db, {
              userId: user.id,
              timezone,
              words: result.words,
              sentencesCount: persistReq.passageSegmentIds.length,
              audioSeconds: result.audioSeconds,
            });
            return row;
          });

          const attemptId = inserted?.id;
          return jsonReply(
            {
              result: {
                ...result,
                matchedErrorRules,
                ...(attemptId ? { attemptId } : {}),
              },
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

      if (persistReq.mode === "shadow_passage") {
        rawMeta.passageSegmentIds = persistReq.passageSegmentIds;
        rawMeta.speed = persistReq.speed;

        try {
          const persisted = await withUser(user, async (db) => {
            const prevRows = await db.query<{ overall: number | string }>(
              `select overall
               from public.speech_attempt
               where user_id = $1 and lesson_id = $2 and mode = 'shadow_passage' and overall is not null
               order by created_at asc`,
              [user.id, persistedLessonId],
            );
            const inserted = await db.one<{ id: string }>(
              `insert into public.speech_attempt (
                 user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at,
                 overall, accuracy, fluency, completeness, prosody,
                 words, raw
               ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb)
               returning id`,
              [
                user.id,
                persistedLessonId,
                persistReq.segmentId,
                "shadow_passage",
                null,
                null,
                result.overall,
                result.accuracy,
                result.fluency,
                result.completeness,
                result.prosody,
                JSON.stringify(result.words),
                JSON.stringify(rawMeta),
              ],
            );
            await recordSpeechProgress(db, {
              userId: user.id,
              timezone,
              words: result.words,
              sentencesCount: persistReq.passageSegmentIds.length,
              audioSeconds: result.audioSeconds,
            });
            return { prevRows, inserted };
          });

          const history = buildShadowFullHistory(
            persisted.prevRows.map((row) => Number(row.overall)),
          );
          const shadowFullComparison = summarizeShadowFullComparison(history, result.overall);
          const attemptId = persisted.inserted?.id;

          return jsonReply(
            {
              result: {
                ...result,
                matchedErrorRules,
                ...(attemptId ? { attemptId } : {}),
                shadowFullComparison,
              },
              quota: updatedQuota,
              ...(attemptId ? { attemptId } : {}),
              shadowFullComparison,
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

      if (persistReq.mode === "repeat") {
        if (persistReq.chunkIndex !== null) rawMeta.chunkIndex = persistReq.chunkIndex;
        if (persistReq.chunkTotal !== null) rawMeta.chunkTotal = persistReq.chunkTotal;
      }

      const itemKey = speechItemKey(persistReq.segmentId, rawMeta);
      const nowMs = Date.now();

      let matchingExisting: StoredAttemptRow[] = [];
      let existingPair: { first: StoredAttemptRow | null; best: StoredAttemptRow | null } = {
        first: null,
        best: null,
      };

      try {
        const existingRows = await withUser(user, (db) =>
          db.query<StoredAttemptRow>(
            `select id, segment_id, overall, audio_path, audio_expires_at, words, raw, created_at
             from public.speech_attempt
             where user_id = $1 and lesson_id = $2 and segment_id = $3 and mode = 'repeat' and audio_path is not null`,
            [user.id, persistedLessonId, persistReq.segmentId],
          ),
        );
        matchingExisting = existingRows.filter(
          (row) => speechItemKey(row.segment_id ?? persistReq.segmentId, row.raw) === itemKey,
        );
        existingPair = selectFirstAndBestRecordings(matchingExisting, nowMs);
      } catch {
        matchingExisting = [];
        existingPair = { first: null, best: null };
      }

      const decision = decideRecordingStorage(existingPair, result.overall, retentionDays);
      let audioPath: string | null = null;
      let audioExpiresAt: string | null = null;

      if (decision.shouldStore) {
        try {
          const candidatePath = recordingPath(user.id, `${randomUUID()}.wav`);
          await putObject("recordings", candidatePath, audioBytes);
          audioPath = candidatePath;
          audioExpiresAt = new Date(nowMs + retentionDays * 86_400_000).toISOString();
        } catch {
          audioPath = null;
          audioExpiresAt = null;
        }
      }

      try {
        const persisted = await withUser(user, async (db) => {
          const inserted = await db.one<{ id: string; created_at?: string | Date }>(
            `insert into public.speech_attempt (
               user_id, lesson_id, segment_id, mode, audio_path, audio_expires_at,
               overall, accuracy, fluency, completeness, prosody,
               words, raw
             ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb)
             returning id, created_at`,
            [
              user.id,
              persistedLessonId,
              persistReq.segmentId,
              persistReq.mode,
              audioPath,
              audioExpiresAt,
              result.overall,
              result.accuracy,
              result.fluency,
              result.completeness,
              result.prosody,
              JSON.stringify(result.words),
              JSON.stringify(rawMeta),
            ],
          );

          let prunedAttemptId: string | null = null;
          let prunedAudioPath: string | null = null;
          if (audioPath !== null && decision.pruneAttemptId && decision.pruneAudioPath) {
            await db.query(
              `update public.speech_attempt
               set audio_path = null, audio_expires_at = null
               where id = $1 and user_id = $2`,
              [decision.pruneAttemptId, user.id],
            );
            prunedAttemptId = decision.pruneAttemptId;
            prunedAudioPath = decision.pruneAudioPath;
          }

          await recordSpeechProgress(db, {
            userId: user.id,
            timezone,
            words: result.words,
            sentencesCount: 1,
            audioSeconds: result.audioSeconds,
          });

          return { inserted, prunedAttemptId, prunedAudioPath };
        });

        if (persisted.prunedAudioPath) {
          await deleteObject("recordings", persisted.prunedAudioPath).catch(() => undefined);
        }

        const attemptId = persisted.inserted?.id;
        const createdAt = persisted.inserted?.created_at ?? new Date(nowMs).toISOString();

        const updatedRows: StoredAttemptRow[] = matchingExisting.filter(
          (row) => row.id !== persisted.prunedAttemptId,
        );
        if (attemptId && audioPath !== null) {
          updatedRows.push({
            id: attemptId,
            segment_id: persistReq.segmentId,
            overall: result.overall,
            audio_path: audioPath,
            audio_expires_at: audioExpiresAt,
            words: result.words,
            raw: rawMeta,
            created_at: createdAt,
          });
        }

        const savedRecordings = toSavedRecordingPair(
          user.id,
          selectFirstAndBestRecordings(updatedRows, nowMs),
        );

        return jsonReply(
          {
            result: {
              ...result,
              matchedErrorRules,
              ...(attemptId ? { attemptId } : {}),
              savedRecordings,
            },
            quota: updatedQuota,
            ...(attemptId ? { attemptId } : {}),
            savedRecordings,
          },
          200,
        );
      } catch {
        if (audioPath !== null) {
          await deleteObject("recordings", audioPath).catch(() => undefined);
        }
        return jsonReply(
          {
            code: "provider_error",
            message: "Không thể lưu kết quả chấm phát âm lúc này. Hãy bấm Chấm lại.",
          },
          500,
        );
      }
    }

    return jsonReply({ result: { ...result, matchedErrorRules }, quota: updatedQuota }, 200);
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
