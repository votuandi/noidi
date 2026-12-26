import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import { readLimited } from "../../../../lib/http/read-limited";
import { isSameOriginRequest } from "../../../../lib/http/same-origin";
import { parseRetentionDays } from "../../../../lib/privacy/retention";

const MAX_BYTES = 1024;
const HEADERS = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: HEADERS });

function readRetentionDays(text: string) {
  try {
    return parseRetentionDays((JSON.parse(text) as { retentionDays?: unknown } | null)?.retentionDays);
  } catch {
    return null;
  }
}

/** Đổi thời hạn lưu bản ghi và ghi nhận lần đầu người học xác nhận. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return fail(403, "forbidden");
  const user = await getCurrentUser();
  if (!user) return fail(401, "unauthorized");
  const text = await readLimited(request, MAX_BYTES);
  if (text === null) return fail(413, "too_large");
  const retentionDays = readRetentionDays(text);
  if (retentionDays === null) return fail(400, "invalid_retention");

  try {
    const consentAt = await withUser(user, async (db) => {
      const row = await db.one<{ recording_consent_at: string }>(
        `insert into public.profile (user_id, recording_retention_days, recording_consent_at)
         values ($1, $2, now())
         on conflict (user_id) do update set
           recording_retention_days = excluded.recording_retention_days,
           recording_consent_at = coalesce(public.profile.recording_consent_at, excluded.recording_consent_at)
         returning recording_consent_at`,
        [user.id, retentionDays],
      );
      // Bản ghi đã có theo thời hạn mới; rút ngắn có thể làm chúng quá hạn ngay.
      // Bản ghi đã hết hạn mà cron chưa kịp xóa thì không được gia hạn lại.
      if (retentionDays > 0) {
        await db.query(
          `update public.speech_attempt set audio_expires_at = created_at + make_interval(days => $2)
           where user_id = $1 and audio_path is not null
             and (audio_expires_at is null or audio_expires_at > now())`,
          [user.id, retentionDays],
        );
      }
      return row?.recording_consent_at ?? null;
    });
    return Response.json({ ok: true, retentionDays, consentAt }, { headers: HEADERS });
  } catch {
    return fail(500, "server_error");
  }
}
