import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { readLimited } from "../../../../lib/http/read-limited";
import { getLocalDateString } from "../../../../lib/scoring/quota";

const MAX_BYTES = 512;
const MAX_SECONDS_PER_REQUEST = 120;
const MAX_SECONDS_PER_DAY = 14400;
const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
const DEFAULT_DAILY_GOAL_MINUTES = 15;

const NO_STORE = { "Cache-Control": "no-store" };

function empty(status: number): Response {
  return new Response(null, { status, headers: NO_STORE });
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

function parseSeconds(raw: string): number | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = (parsed as { seconds?: unknown }).seconds;
    if (typeof value !== "number" || !Number.isInteger(value)) return null;
    if (value < 1 || value > MAX_SECONDS_PER_REQUEST) return null;
    return value;
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return empty(403);
  }

  const user = await getCurrentUser();
  if (!user) return empty(401);

  const text = await readLimited(request, MAX_BYTES);
  if (text === null) return empty(413);

  const seconds = parseSeconds(text);
  if (seconds === null) return empty(400);

  try {
    return await withUser(user, async (db) => {
      const profile = await db.one<{ timezone: string; daily_minutes: number | null }>(
        "select timezone, daily_minutes from public.profile where user_id = $1",
        [user.id],
      );

      const timezone = profile?.timezone || DEFAULT_TIMEZONE;
      const dailyGoalMinutes =
        profile?.daily_minutes && profile.daily_minutes > 0
          ? profile.daily_minutes
          : DEFAULT_DAILY_GOAL_MINUTES;
      const today = getLocalDateString(timezone);

      const existing = await db.one<{
        minutes: number;
        commute_minutes: number;
        commute_seconds: number;
      }>(
        "select minutes, commute_minutes, commute_seconds from public.daily_activity where user_id = $1 and date = $2 for update",
        [user.id, today],
      );

      const existingMinutes = existing?.minutes ?? 0;
      const existingCommuteMinutes = existing?.commute_minutes ?? 0;
      const existingCommuteSeconds = existing?.commute_seconds ?? 0;

      const cappedAdd = Math.max(
        0,
        Math.min(seconds, MAX_SECONDS_PER_DAY - existingCommuteSeconds),
      );

      if (cappedAdd === 0 && existing) {
        return json({
          minutes: existingMinutes,
          commuteMinutes: existingCommuteMinutes,
          commuteSeconds: existingCommuteSeconds,
          dailyGoalMinutes,
        });
      }

      const newCommuteSeconds = existingCommuteSeconds + cappedAdd;
      const deltaMinutes =
        Math.floor(newCommuteSeconds / 60) - Math.floor(existingCommuteSeconds / 60);

      const updated = await db.one<{
        minutes: number;
        commute_minutes: number;
        commute_seconds: number;
      }>(
        `insert into public.daily_activity (user_id, date, minutes, commute_minutes, commute_seconds)
         values ($1, $2, $3, $3, $4)
         on conflict (user_id, date) do update
           set minutes = public.daily_activity.minutes + $3,
               commute_minutes = public.daily_activity.commute_minutes + $3,
               commute_seconds = $4
         returning minutes, commute_minutes, commute_seconds`,
        [user.id, today, deltaMinutes, newCommuteSeconds],
      );

      return json({
        minutes: updated?.minutes ?? existingMinutes + deltaMinutes,
        commuteMinutes: updated?.commute_minutes ?? existingCommuteMinutes + deltaMinutes,
        commuteSeconds: updated?.commute_seconds ?? newCommuteSeconds,
        dailyGoalMinutes,
      });
    });
  } catch {
    return empty(500);
  }
}
