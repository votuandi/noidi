import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { withUser } from "../../../lib/db";
import { listAvailableSpeechProviders } from "../../../lib/scoring";
import {
  DEFAULT_TIMEZONE,
  getActiveSpeechConfig,
  getUserSpeechQuota,
} from "../../../lib/scoring/quota";
import { MAX_SPEECH_TOKEN_TTL_SECONDS, signSpeechToken } from "../../../lib/scoring/token";

const HEADERS = { "Cache-Control": "no-store" };

function jsonReply(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return emptyReply(403);
  }

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);

  const config = await getActiveSpeechConfig();
  const available = listAvailableSpeechProviders();
  if (!available.some((p) => p.name === config.provider)) {
    return jsonReply(
      {
        code: "unavailable",
        message: "Dịch vụ chấm phát âm hiện chưa được cấu hình trên máy chủ.",
      },
      503,
    );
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
    // Fallback Asia/Ho_Chi_Minh nếu chưa có profile
  }

  const quota = await getUserSpeechQuota(user.id, timezone, config.dailyLimitSeconds);
  if (quota.exceeded) {
    return jsonReply(
      {
        code: "quota_exceeded",
        message:
          "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn vẫn có thể nghe và ghi âm bình thường.",
        usedSeconds: quota.usedSeconds,
        dailyLimitSeconds: quota.dailyLimitSeconds,
        remainingSeconds: 0,
      },
      429,
    );
  }

  let signed: { token: string; expiresAt: string; ttlSeconds: number };
  try {
    signed = signSpeechToken({
      userId: user.id,
      provider: config.provider,
      ttlSeconds: MAX_SPEECH_TOKEN_TTL_SECONDS,
    });
  } catch {
    return jsonReply(
      {
        code: "unavailable",
        message: "Máy chủ chưa cấu hình khóa ký phiên chấm phát âm.",
      },
      503,
    );
  }

  return jsonReply(
    {
      token: signed.token,
      expiresAt: signed.expiresAt,
      ttlSeconds: signed.ttlSeconds,
      provider: config.provider,
      usedSeconds: quota.usedSeconds,
      dailyLimitSeconds: quota.dailyLimitSeconds,
      remainingSeconds: quota.remainingSeconds,
    },
    200,
  );
}
