import { system, type Db } from "../../lib/db";
import { mailConfigured } from "../../lib/auth/email";
import {
  getVapidConfig,
  isPushFakeEnabled,
  sendWebPush,
} from "../../lib/push/web-push";
import { isReminderDueNow } from "./config";
import { lessonPath, sendReminderEmail } from "./email";
import {
  computeStreakDays,
  DEFAULT_TIMEZONE,
  DEFAULT_DAILY_GOAL_MINUTES,
} from "../progress/metrics";
import { getLocalDateString } from "../../lib/scoring/quota";

type User = { id: string; email: string };
type Profile = User & {
  timezone: string;
  daily_minutes: number | null;
  reminder_time: string;
  reminder_enabled: boolean;
};
type Params = User & {
  localDate: string;
  dailyGoalMinutes: number;
  todayMinutes: number;
  isTest: boolean;
};
type Channel = { status: "sent" | "not_configured" | "failed"; error?: string };
type Push = {
  attempted: number;
  sent: number;
  status: Channel["status"] | "no_subscription";
  error?: string;
};
export async function pickSuggestedLessonForUser(db: Db, userId: string) {
  return db.one<{ slug: string; title: string }>(
    `select slug,title from public.lesson l where status='published'
 order by exists(select 1 from public.lesson_progress p where p.user_id=$1 and p.lesson_id=l.id and p.completed_at is not null),l.created_at desc,l.id limit 1`,
    [userId],
  );
}
async function deliverPush(
  db: Db,
  userId: string,
  payload: object,
): Promise<Push> {
  const subscriptions = await db.query<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    "select id,endpoint,p256dh,auth from public.push_subscription where user_id=$1",
    [userId],
  );
  if (!subscriptions.length)
    return { attempted: 0, sent: 0, status: "no_subscription" };
  if (!getVapidConfig() && !isPushFakeEnabled())
    return { attempted: 0, sent: 0, status: "not_configured" };
  const results = await Promise.all(
    subscriptions.map(async (sub) => {
      const result = await sendWebPush(sub, payload);
      if (!result.ok && result.gone)
        await db.query(
          "delete from public.push_subscription where id=$1 and user_id=$2",
          [sub.id, userId],
        );
      return result.ok;
    }),
  );
  const sent = results.filter(Boolean).length;
  return {
    attempted: subscriptions.length,
    sent,
    status: sent ? "sent" : "failed",
  };
}
export async function sendReminderToUser(db: Db, params: Params) {
  const {
    id,
    email: to,
    localDate,
    isTest,
    dailyGoalMinutes,
    todayMinutes,
  } = params;
  const lesson = await pickSuggestedLessonForUser(db, id);
  async function log(channel: string, status: string) {
    await db.query(
      `insert into public.reminder_log(user_id,local_date,channel,status,is_test,lesson_slug,error_message)
 values($1,$2,$3,$4,$5,$6,$7)`,
      [
        id,
        localDate,
        channel,
        status === "sent" ? "sent" : "failed",
        isTest,
        lesson?.slug ?? null,
        status === "sent" ? null : status,
      ],
    );
  }
  const push = await deliverPush(db, id, {
    title: "Đến giờ học cùng NóiĐi",
    body: lesson?.title ?? "Cùng hoàn thành mục tiêu hôm nay nhé!",
    url: lessonPath(lesson),
    tag: isTest ? "test" : "daily-" + localDate,
  });
  if (isTest || push.attempted) await log("push", push.status);
  let email: Channel = { status: "not_configured" };
  if (isTest || !push.sent) {
    if (mailConfigured() && process.env.APP_URL) {
      const dates = await db.query<{ date: string }>(
        "select date::text from public.daily_activity where user_id=$1 and date between $2::date-400 and $2::date and minutes >= $3",
        [id, localDate, dailyGoalMinutes],
      );
      try {
        await sendReminderEmail(to, {
          appOrigin: new URL(process.env.APP_URL).origin,
          lesson,
          dailyGoalMinutes,
          todayMinutes,
          streakDays: computeStreakDays(
            dates.map((r) => r.date),
            localDate,
          ),
        });
        email = { status: "sent" };
      } catch {
        email = { status: "failed" };
      }
    }
    await log("email", email.status);
  }
  return { ok: true, lessonTitle: lesson?.title ?? null, push, email };
}
export async function sendAdminTestReminder(user: User) {
  return system(async (db) => {
    const profile = await db.one<Profile>(
      "select timezone,daily_minutes from public.profile where user_id=$1",
      [user.id],
    );
    const localDate = getLocalDateString(
      profile?.timezone || DEFAULT_TIMEZONE,
      new Date(),
    );
    const today = await db.one<{ minutes: number }>(
      "select minutes from public.daily_activity where user_id=$1 and date=$2",
      [user.id, localDate],
    );
    return sendReminderToUser(db, {
      ...user,
      isTest: true,
      localDate,
      todayMinutes: today?.minutes ?? 0,
      dailyGoalMinutes: profile?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES,
    });
  });
}
export async function runScheduledReminders({
  now = new Date(),
}: { now?: Date } = {}) {
  const users = await system((db) =>
    db.query<Profile>(`select u.id,u.email,p.timezone,p.daily_minutes,p.reminder_time,p.reminder_enabled
 from public.profile p join auth.users u on u.id=p.user_id where p.reminder_enabled=true and p.reminder_time is not null`),
  );
  const counts = {
    scanned: users.length,
    sentPush: 0,
    sentEmail: 0,
    skipped: 0,
    failed: 0,
  };
  for (const user of users) {
    const { due, localDate } = isReminderDueNow({
      timezone: user.timezone,
      reminderTime: user.reminder_time,
      now,
    });
    if (!due || !user.reminder_enabled) {
      counts.skipped++;
      continue;
    }
    try {
      const outcome = await system(async (db) => {
        // Khóa trước khi gửi, rồi đọc lại nhật ký trong cùng giao dịch.
        const lock = await db.one<{ locked: boolean }>(
          "select pg_try_advisory_xact_lock(hashtextextended($1,0)) as locked",
          [user.id + localDate],
        );
        if (!lock?.locked) return "skipped" as const;
        const state = await db.one<{ minutes: number; sent: boolean; daily_minutes: number | null }>(
          `select p.daily_minutes, coalesce(a.minutes,0) minutes,
 exists(select 1 from public.reminder_log where user_id=$1 and local_date=$2 and not is_test and status='sent') sent
 from public.profile p left join public.daily_activity a on a.user_id=p.user_id and a.date=$2
 where p.user_id=$1 and p.reminder_enabled and p.reminder_time=$3 and p.timezone=$4`,
          [user.id, localDate, user.reminder_time, user.timezone],
        );
        const dailyGoalMinutes =
          state?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES;
        if (!state || state.sent || state.minutes >= dailyGoalMinutes)
          return "skipped" as const;
        const report = await sendReminderToUser(db, {
          ...user,
          isTest: false,
          localDate,
          dailyGoalMinutes,
          todayMinutes: state.minutes,
        });
        return report.push.sent
          ? ("sentPush" as const)
          : report.email.status === "sent"
            ? ("sentEmail" as const)
            : ("failed" as const);
      });
      counts[outcome]++;
    } catch (e) {
      if ((e as { code?: string })?.code === "23505") counts.skipped++;
      else counts.failed++;
    }
  }
  return counts;
}
