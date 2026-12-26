import { resolveAppOrigin } from "../../../lib/auth/origin";
import { getCurrentUser } from "../../../lib/auth/session";
import { readLimited } from "../../../lib/http/read-limited";
import { withUser } from "../../../lib/db";
import { DEFAULT_TIMEZONE } from "../../../lib/scoring/quota";
import {
  computeStreakDays,
  DEFAULT_DAILY_GOAL_MINUTES,
} from "../../../features/progress/metrics";
import {
  creditPlayback,
  parsePlaybackIntervals,
  type PlaybackInterval,
} from "../../../features/habits/activity";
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
      !Number.isSafeInteger(data?.endedAtMs) ||
      data.endedAtMs <= 0 ||
      data.source !== "audio"
    )
      return fail(400);

    const outcome = await withUser(user, async (db) => {
      const profile = await db.one<{
        timezone: string;
        daily_minutes: number | null;
      }>("select timezone,daily_minutes from public.profile where user_id=$1", [
        user.id,
      ]);
      const dailyGoalMinutes =
        profile?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES;
      // Cùng một khóa cho hai tab và cho cả hai ngày khi gói phát đi qua nửa đêm.
      await db.query("select pg_advisory_xact_lock(hashtextextended($1, 2))", [
        user.id,
      ]);
      const clock = await db.one<{
        date: string;
        yesterday: string;
        nowMs: number;
        midnightMs: number;
        recentIntervals: unknown;
      }>(
        `with local_day as (select (now() at time zone $2)::date as day)
         select day::text as date, (day-1)::text as yesterday,
           floor(extract(epoch from now()) * 1000)::float8 as "nowMs",
           extract(epoch from (day::timestamp at time zone $2))::float8 * 1000 as "midnightMs",
           coalesce((
             select jsonb_agg(elem)
             from public.daily_activity da,
                  jsonb_array_elements(coalesce(da.recent_intervals, '[]'::jsonb)) elem
             where da.user_id=$1 and da.date between day-1 and day
           ), '[]'::jsonb) as "recentIntervals"
         from local_day`,
        [user.id, profile?.timezone || DEFAULT_TIMEZONE],
      );
      if (!clock) throw new Error("Missing server clock");

      const recentIntervals: PlaybackInterval[] = parsePlaybackIntervals(
        clock.recentIntervals,
      );
      const credited = creditPlayback(
        data.seconds,
        {
          nowMs: clock.nowMs,
          midnightMs: clock.midnightMs,
          recentIntervals,
        },
        data.endedAtMs,
      );
      if (credited.stale) {
        return { kind: "stale" as const };
      }

      const { date, yesterday } = clock;
      if (credited.prevDaySeconds > 0) {
        await addActiveSeconds(db, user.id, yesterday, credited.prevDaySeconds);
      }
      await addActiveSeconds(db, user.id, date, credited.todaySeconds);
      await db.query(
        `update public.daily_activity
         set last_activity_at = greatest(
               coalesce(last_activity_at, '-infinity'::timestamptz),
               to_timestamp($3::float8 / 1000.0)
             ),
             recent_intervals = $4::jsonb
         where user_id=$1 and date=$2`,
        [user.id, date, credited.endMs, JSON.stringify(credited.nextIntervals)],
      );

      const rows = await db.query<{
        date: string;
        minutes: number;
        active_seconds: number;
      }>(
        "select date::text,minutes,active_seconds from public.daily_activity where user_id=$1 and date >= current_date - 400 and date <= $2::date",
        [user.id, date],
      );
      const today = rows.find((row) => row.date === date);
      if (!today) throw new Error("Missing activity");
      return {
        kind: "ok" as const,
        payload: {
          minutes: today.minutes,
          activeSeconds: today.active_seconds,
          dailyGoalMinutes,
          goalMet: today.minutes >= dailyGoalMinutes,
          streakDays: computeStreakDays(
            rows
              .filter((r) => r.minutes >= dailyGoalMinutes)
              .map((r) => r.date),
            date,
          ),
        },
      };
    });

    if (outcome.kind === "stale") return fail(400);
    return Response.json(outcome.payload);
  } catch {
    return fail(500);
  }
}
