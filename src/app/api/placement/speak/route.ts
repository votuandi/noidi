import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import { createServerScoringAdapter, ScoringError } from "../../../../lib/scoring";
import {
  DEFAULT_TIMEZONE,
  getActiveSpeechConfig,
  getLocalDateString,
  getUserSpeechQuota,
  recordSpeechUsage,
  type SpeechUsageStatus,
} from "../../../../lib/scoring/quota";
import { getModeAudioLimits, parseWavInfo } from "../../../../lib/scoring/wav";
import { isValidUuid, SPEAKING_PROMPTS } from "../../../../features/placement/config";
import type { PlacementSpeakingEntry } from "../../../../features/placement/scoring";

const HEADERS = { "Cache-Control": "no-store" };

function parseSpeakingResults(raw: unknown): PlacementSpeakingEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is PlacementSpeakingEntry =>
      !!item &&
      typeof item === "object" &&
      typeof (item as PlacementSpeakingEntry).sentenceIndex === "number" &&
      typeof (item as PlacementSpeakingEntry).score === "number",
  );
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return new Response(null, { status: 403, headers: HEADERS });
  }

  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401, headers: HEADERS });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "Dữ liệu gửi lên phải là multipart/form-data." },
      { status: 400, headers: HEADERS },
    );
  }

  const rawAttemptId = formData.get("attemptId");
  if (!isValidUuid(rawAttemptId)) {
    return Response.json(
      { error: "Mã phiên làm bài không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  const rawIndex = formData.get("sentenceIndex");
  const sentenceIndex =
    typeof rawIndex === "string" && /^[012]$/.test(rawIndex.trim())
      ? Number(rawIndex.trim())
      : -1;
  const prompt = SPEAKING_PROMPTS.find((p) => p.index === sentenceIndex);
  if (!prompt) {
    return Response.json(
      { error: "Chỉ số câu đọc mẫu không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  const audioField = formData.get("audio");
  if (!(audioField instanceof Blob)) {
    return Response.json(
      { error: "Thiếu tệp âm thanh WAV." },
      { status: 400, headers: HEADERS },
    );
  }

  const modeLimits = getModeAudioLimits("repeat");
  if (audioField.size > modeLimits.maxBytes) {
    return Response.json(
      { error: "Tệp âm thanh vượt quá kích thước cho phép." },
      { status: 413, headers: HEADERS },
    );
  }

  const audioBytes = new Uint8Array(await audioField.arrayBuffer());
  let wavInfo: ReturnType<typeof parseWavInfo>;
  try {
    wavInfo = parseWavInfo(audioBytes, modeLimits);
  } catch (err) {
    return Response.json(
      { error: err instanceof ScoringError ? err.message : "Tệp WAV không hợp lệ." },
      { status: err instanceof ScoringError && err.status === 413 ? 413 : 400, headers: HEADERS },
    );
  }

  const attempt = await withUser(user, (db) =>
    db.one<{
      id: string;
      timezone: string | null;
      completed_at: string | null;
    }>(
      `select id, timezone, completed_at
       from public.placement_attempt
       where id = $1 and user_id = $2`,
      [rawAttemptId, user.id],
    ),
  );

  if (!attempt) {
    return Response.json(
      { error: "Không tìm thấy phiên xếp trình độ." },
      { status: 404, headers: HEADERS },
    );
  }
  if (attempt.completed_at !== null) {
    return Response.json(
      { error: "Phiên xếp trình độ này đã hoàn tất." },
      { status: 400, headers: HEADERS },
    );
  }

  const timezone = attempt.timezone?.trim() || DEFAULT_TIMEZONE;
  const config = await getActiveSpeechConfig();
  const usageDate = getLocalDateString(timezone);
  const quota = await getUserSpeechQuota(user.id, timezone, config.dailyLimitSeconds);

  if (
    quota.exceeded ||
    config.dailyLimitSeconds <= 0 ||
    quota.usedSeconds + wavInfo.audioSeconds > config.dailyLimitSeconds
  ) {
    return Response.json(
      {
        error:
          "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn có thể bỏ qua bước nói để xem kết quả.",
      },
      { status: 429, headers: HEADERS },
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

    return Response.json(
      {
        error:
          err instanceof ScoringError
            ? err.message
            : "Dịch vụ chấm phát âm hiện chưa sẵn sàng.",
      },
      { status: 503, headers: HEADERS },
    );
  }

  const startedAt = Date.now();
  let assessed: Awaited<ReturnType<typeof adapter.assess>>;
  try {
    assessed = await adapter.assess(audioBytes, prompt.text, "en-US", {
      mode: "repeat",
      timeoutMs: modeLimits.timeoutMs,
    });
  } catch (err) {
    const elapsed = Math.max(0, Date.now() - startedAt);
    let usageStatus: SpeechUsageStatus = "upstream_error";
    let httpStatus = 502;
    let message = "Không thể chấm phát âm lúc này. Bạn có thể thử lại hoặc bỏ qua bước nói.";

    if (err instanceof ScoringError) {
      message = err.message;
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

    return Response.json({ error: message }, { status: httpStatus, headers: HEADERS });
  }

  const elapsed = Math.max(0, Date.now() - startedAt);
  await recordSpeechUsage({
    userId: user.id,
    usageDate,
    provider: config.provider,
    audioSeconds: wavInfo.audioSeconds,
    latencyMs: elapsed,
    status: "ok",
  }).catch(() => undefined);

  const entry: PlacementSpeakingEntry = {
    sentenceIndex,
    score: Math.round(assessed.overall),
    accuracy: Math.round(assessed.accuracy),
    fluency: Math.round(assessed.fluency),
  };

  const completedCount = await withUser(user, async (db) => {
    const row = await db.one<{ speaking_results: unknown; completed_at: string | null }>(
      `select speaking_results, completed_at
       from public.placement_attempt
       where id = $1 and user_id = $2
       for update`,
      [attempt.id, user.id],
    );
    const existing = parseSpeakingResults(row?.speaking_results);
    if (!row || row.completed_at) {
      return existing.length;
    }
    const next = [
      ...existing.filter((item) => item.sentenceIndex !== sentenceIndex),
      entry,
    ].sort((a, b) => a.sentenceIndex - b.sentenceIndex);

    await db.query(
      `update public.placement_attempt
       set speaking_results = $1::jsonb
       where id = $2 and user_id = $3 and completed_at is null`,
      [JSON.stringify(next), attempt.id, user.id],
    );

    return next.length;
  });

  return Response.json(
    {
      sentenceIndex: entry.sentenceIndex,
      score: entry.score,
      accuracy: entry.accuracy,
      fluency: entry.fluency,
      completedCount,
    },
    { status: 200, headers: HEADERS },
  );
}
