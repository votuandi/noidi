import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { readLimited } from "../../../lib/http/read-limited";
import { withUser } from "../../../lib/db";
import {
  getLocalDateString,
  DEFAULT_TIMEZONE,
} from "../../../lib/scoring/quota";
import {
  computeStreakDays,
  DEFAULT_DAILY_GOAL_MINUTES,
} from "../../../features/progress/metrics";
import { addActiveSeconds } from "../../../features/progress/record";

const fail = (status: number) => Response.json({ ok: false }, { status });
export async function POST(request: Request) {
  try {
    if (
      !request.headers.get("origin") ||
      request.headers.get("origin") !== resolveAppOrigin(request.url)
    )
      return fail(403);
    const user = await getCurrentUser();
    if (!user) return fail(401);
    const body = await readLimited(request, 512);
    if (body === null) return fail(413);
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return fail(400);
    }
    if (
      !Number.isInteger(data?.seconds) ||
      data.seconds < 1 ||
      data.seconds > 120 ||
      !["audio", "recording"].includes(data.source)
    )
      return fail(400);
    const result = await withUser(user, async (db) => {
      const profile = await db.one<{
        timezone: string;
        daily_minutes: number | null;
      }>("select timezone,daily_minutes from public.profile where user_id=$1", [
        user.id,
      ]);
      const date = getLocalDateString(
        profile?.timezone || DEFAULT_TIMEZONE,
        new Date(),
      );
      const dailyGoalMinutes =
        profile?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES;
      await addActiveSeconds(db, user.id, date, data.seconds);
      const rows = await db.query<{
        date: string;
        minutes: number;
        active_seconds: number;
      }>(
        "select date::text,minutes,active_seconds from public.daily_activity where user_id=$1 and date between $2::date-59 and $2::date",
        [user.id, date],
      );
      const today = rows.find((row) => row.date === date);
      if (!today) throw new Error("Missing activity");
      return {
        minutes: today.minutes,
        activeSeconds: today.active_seconds,
        dailyGoalMinutes,
        goalMet: today.minutes >= dailyGoalMinutes,
        streakDays: computeStreakDays(
          rows.filter((r) => r.minutes >= dailyGoalMinutes).map((r) => r.date),
          date,
        ),
      };
    });
    return Response.json(result);
  } catch {
    return fail(500);
  }
}
