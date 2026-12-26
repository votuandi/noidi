import { timingSafeEqual } from "node:crypto";
import { runScheduledReminders } from "../../../../features/habits/dispatch";

export const maxDuration = 300;

const MIN_SECRET_LENGTH = 16;
const HEADERS = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) =>
  Response.json({ ok: false, error }, { status, headers: HEADERS });

function isAuthorized(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Vercel Cron (vercel.json) gọi mỗi 15 phút kèm "Authorization: Bearer <CRON_SECRET>". */
export async function GET(request: Request): Promise<Response> {
  // Đọc header trước mọi nhánh return để Next không dựng sẵn câu trả lời 503 lúc build.
  const authorization = request.headers.get("authorization");
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < MIN_SECRET_LENGTH)
    return fail(503, "cron_not_configured");
  if (!isAuthorized(authorization, secret)) return fail(401, "unauthorized");
  try {
    return Response.json(await runScheduledReminders(), { headers: HEADERS });
  } catch {
    return fail(500, "server_error");
  }
}
