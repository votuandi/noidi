import { system } from "../db/pool";
import type { Tables } from "../db/types";
import type { SpeechProviderName, SpeechQuota } from "./types";

export const DEFAULT_SPEECH_DAILY_LIMIT_SECONDS = 300;
export const MAX_SPEECH_DAILY_LIMIT_SECONDS = 3600;
export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

export type SpeechUsageStatus =
  | "ok"
  | "timeout"
  | "upstream_error"
  | "unavailable"
  | "invalid_audio";

export function isSpeechProviderName(value: unknown): value is SpeechProviderName {
  return value === "azure" || value === "fake";
}

export function getLocalDateString(tz: string, now: Date = new Date()): string {
  const candidate = tz?.trim() || DEFAULT_TIMEZONE;
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: candidate,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Múi giờ không hợp lệ -> fallback về Asia/Ho_Chi_Minh
  }

  const fallback = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = fallback.find((p) => p.type === "year")?.value ?? "1970";
  const month = fallback.find((p) => p.type === "month")?.value ?? "01";
  const day = fallback.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function hasAzureKeys(env: Record<string, string | undefined>): boolean {
  return Boolean(env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim());
}

function isFakeEnabled(env: Record<string, string | undefined>): boolean {
  return env.NOIDI_SPEECH_FAKE?.trim() === "1";
}

export function defaultSpeechConfig(
  env: Record<string, string | undefined> = process.env,
): { provider: SpeechProviderName; dailyLimitSeconds: number } {
  const provider: SpeechProviderName =
    !hasAzureKeys(env) && isFakeEnabled(env) ? "fake" : "azure";
  return {
    provider,
    dailyLimitSeconds: DEFAULT_SPEECH_DAILY_LIMIT_SECONDS,
  };
}

export async function getActiveSpeechConfig(
  env: Record<string, string | undefined> = process.env,
): Promise<{ provider: SpeechProviderName; dailyLimitSeconds: number }> {
  try {
    const row = await system((db) =>
      db.one<Pick<Tables<"ai_setting">, "speech_provider" | "speech_daily_limit_seconds">>(
        "select speech_provider, speech_daily_limit_seconds from public.ai_setting where id = 1",
      ),
    );
    if (row) {
      const limit = Number.isInteger(row.speech_daily_limit_seconds)
        ? Math.min(MAX_SPEECH_DAILY_LIMIT_SECONDS, Math.max(0, row.speech_daily_limit_seconds))
        : DEFAULT_SPEECH_DAILY_LIMIT_SECONDS;
      const dbProvider = isSpeechProviderName(row.speech_provider) ? row.speech_provider : "azure";

      // Nếu DB đang chọn fake nhưng env không bật NOIDI_SPEECH_FAKE=1 thì không cho chạy fake
      if (dbProvider === "fake" && !isFakeEnabled(env)) {
        return { provider: "azure", dailyLimitSeconds: limit };
      }
      // Nếu DB chọn azure nhưng chưa có khóa Azure mà có bật fake thì fallback sang fake
      if (dbProvider === "azure" && !hasAzureKeys(env) && isFakeEnabled(env)) {
        return { provider: "fake", dailyLimitSeconds: limit };
      }
      return { provider: dbProvider, dailyLimitSeconds: limit };
    }
  } catch {
    // Fallback khi DB chưa sẵn sàng.
  }

  return defaultSpeechConfig(env);
}

export function buildSpeechQuota(usedSeconds: number, dailyLimitSeconds: number): SpeechQuota {
  const used = Math.max(0, Math.round(usedSeconds * 100) / 100);
  const limit = Math.max(0, Math.round(dailyLimitSeconds));
  const remaining = Math.max(0, Math.round((limit - used) * 100) / 100);
  return {
    usedSeconds: used,
    dailyLimitSeconds: limit,
    remainingSeconds: remaining,
    exceeded: limit <= 0 || used >= limit,
  };
}

export async function getUserSpeechQuota(
  userId: string,
  timezone: string,
  dailyLimitSeconds: number,
  now: Date = new Date(),
): Promise<SpeechQuota> {
  const usageDate = getLocalDateString(timezone, now);
  const row = await system((db) =>
    db.one<{ used_seconds: string | number }>(
      `select coalesce(sum(audio_seconds), 0) as used_seconds
       from public.speech_usage_log
       where user_id = $1 and usage_date = $2 and status = 'ok'`,
      [userId, usageDate],
    ),
  );
  const used = Number(row?.used_seconds ?? 0);
  return buildSpeechQuota(Number.isFinite(used) ? used : 0, dailyLimitSeconds);
}

export async function recordSpeechUsage(entry: {
  userId: string;
  usageDate: string;
  provider: SpeechProviderName;
  audioSeconds: number;
  latencyMs: number | null;
  status: SpeechUsageStatus;
}): Promise<void> {
  const safeSeconds = Math.max(0, Math.round(entry.audioSeconds * 100) / 100);
  const safeLatency =
    entry.latencyMs !== null && Number.isFinite(entry.latencyMs)
      ? Math.max(0, Math.round(entry.latencyMs))
      : null;

  await system((db) =>
    db.query(
      `insert into public.speech_usage_log (user_id, usage_date, provider, audio_seconds, latency_ms, status)
       values ($1, $2, $3, $4, $5, $6)`,
      [entry.userId, entry.usageDate, entry.provider, safeSeconds, safeLatency, entry.status],
    ),
  );
}
