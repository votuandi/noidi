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
  claimId: string | null;
};
type Channel = { status: "sent" | "not_configured" | "failed"; error?: string };
type Push = {
  ambiguous?: boolean;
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
type Subscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

async function deliverPush(
  subscriptions: Subscription[],
  payload: object,
): Promise<Push> {
  if (!subscriptions.length)
    return { attempted: 0, sent: 0, status: "no_subscription" };
  if (!getVapidConfig() && !isPushFakeEnabled())
    return { attempted: 0, sent: 0, status: "not_configured" };
  let sent = 0,
    ambiguous = false;
  for (let i = 0; i < subscriptions.length; i += 3) {
    const group = subscriptions.slice(i, i + 3);
    const results = await Promise.all(
      group.map((sub) => sendWebPush(sub, payload)),
    );
    for (const [index, result] of results.entries()) {
      if (result.ok) sent++;
      else if (result.ambiguous) ambiguous = true;
      else if (result.gone) {
        const sub = group[index];
        await system((db) =>
          db.query(
            "delete from public.push_subscription where id=$1 and endpoint=$2",
            [sub.id, sub.endpoint],
          ),
        );
      }
    }
  }
  return {
    attempted: subscriptions.length,
    sent,
    status: sent ? "sent" : "failed",
    ambiguous,
  };
}

async function sendReminderToUser(params: Params) {
  const {
    id,
    email: to,
    localDate,
    dailyGoalMinutes,
    todayMinutes,
    claimId,
  } = params;
  const isTest = claimId === null;
  const { lesson, subscriptions } = await system(async (db) => ({
    lesson: await pickSuggestedLessonForUser(db, id),
    subscriptions: await db.query<Subscription>(
      "select id,endpoint,p256dh,auth from public.push_subscription where user_id=$1 order by updated_at desc,id limit 10",
      [id],
    ),
  }));
  const push = await deliverPush(subscriptions, {
    title: "Đến giờ học cùng NóiĐi",
    body: lesson?.title ?? "Cùng hoàn thành mục tiêu hôm nay nhé!",
    url: lessonPath(lesson),
    tag: isTest ? "test" : "daily-" + localDate,
  });
  let email: Channel = { status: "not_configured" };
  let emailAmbiguous = false;
  const useEmail = isTest || (!push.sent && !push.ambiguous);
  if (useEmail && mailConfigured() && process.env.APP_URL) {
    const dates = await system((db) =>
      db.query<{ date: string }>(
        "select date::text from public.daily_activity where user_id=$1 and date >= current_date - 400 and date <= $2::date and minutes >= $3",
        [id, localDate, dailyGoalMinutes],
      ),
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
    } catch (error) {
      const code = (error as { responseCode?: number })?.responseCode;
      emailAmbiguous = !(code && code >= 400 && code < 600);
      email = { status: "failed" };
    }
  }
  await system(async (db) => {
    if (isTest) {
      for (const [channel, result] of [
        ["push", push],
        ["email", email],
      ] as const) {
        await db.query(
          `insert into public.reminder_log(user_id,local_date,target_date,channel,status,is_test,lesson_slug,error_message)
          values($1,$2,$2,$3,$4,$5,$6,$7)`,
          [
            id,
            localDate,
            channel,
            result.status === "sent" ? "sent" : "failed",
            true,
            lesson?.slug ?? null,
            result.status === "sent" ? null : result.status,
          ],
        );
      }
      return;
    }
    const sent = push.sent > 0 || email.status === "sent";
    // Nếu mất phản hồi, giữ quyền gửi để lượt cron sau không gửi trùng.
    const status = sent
      ? "sent"
      : push.ambiguous || emailAmbiguous
        ? "pending"
        : "failed";
    await db.query(
      `update public.reminder_log set channel=$2,status=$3,lesson_slug=$4,error_message=$5
     where id=$1 and status='pending' and not is_test`,
      [
        claimId,
        useEmail ? "email" : "push",
        status,
        lesson?.slug ?? null,
        sent ? null : status === "pending" ? "delivery_unknown" : email.status,
      ],
    );
  });
  return { ok: true, lessonTitle: lesson?.title ?? null, push, email };
}

export async function sendAdminTestReminder(user: User) {
  const params = await system(async (db) => {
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
    return {
      ...user,
      claimId: null,
      localDate,
      todayMinutes: today?.minutes ?? 0,
      dailyGoalMinutes: profile?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES,
    };
  });
  return sendReminderToUser(params);
}

async function reserve(
  user: Profile,
  sentLocalDate: string,
  targetLocalDate: string,
) {
  return system(async (db) => {
    const state = await db.one<{
      minutes: number;
      daily_minutes: number | null;
    }>(
      `select p.daily_minutes,coalesce(a.minutes,0) minutes
      from public.profile p left join public.daily_activity a on a.user_id=p.user_id and a.date=$2
      where p.user_id=$1 and p.reminder_enabled and p.reminder_time=$3 and p.timezone=$4`,
      [user.id, targetLocalDate, user.reminder_time, user.timezone],
    );
    const dailyGoalMinutes = state?.daily_minutes ?? DEFAULT_DAILY_GOAL_MINUTES;
    if (!state || state.minutes >= dailyGoalMinutes) return null;
    const claim = await db.one<{ id: string }>(
      `insert into public.reminder_log(user_id,local_date,target_date,channel,status,is_test)
      values($1,$2,$3,'push','pending',false) on conflict do nothing returning id`,
      [user.id, sentLocalDate, targetLocalDate],
    );
    return (
      claim && {
        ...user,
        claimId: claim.id,
        localDate: targetLocalDate,
        dailyGoalMinutes,
        todayMinutes: state.minutes,
      }
    );
  });
}

export async function runScheduledReminders({
  now = new Date(),
}: { now?: Date } = {}) {
  const counts = {
    scanned: 0,
    sentPush: 0,
    sentEmail: 0,
    skipped: 0,
    failed: 0,
  };
  let cursor: string | null = null;
  for (;;) {
    const users: Profile[] = await system((db) =>
      db.query<Profile>(
        `select u.id,u.email,p.timezone,p.daily_minutes,p.reminder_time,p.reminder_enabled
    from public.profile p join auth.users u on u.id=p.user_id
    where p.reminder_enabled=true and p.reminder_time is not null and ($1::uuid is null or u.id>$1)
    order by u.id limit 200`,
        [cursor],
      ),
    );
    counts.scanned += users.length;
    for (const user of users) {
      const { due, localDate: targetLocalDate } = isReminderDueNow({
        timezone: user.timezone,
        reminderTime: user.reminder_time,
        now,
      });
      if (!due || !user.reminder_enabled) {
        counts.skipped++;
        continue;
      }
      try {
        const sentLocalDate = getLocalDateString(user.timezone, now);
        const params = await reserve(user, sentLocalDate, targetLocalDate);
        if (!params) {
          counts.skipped++;
          continue;
        }
        const report = await sendReminderToUser(params);
        if (report.push.sent) counts.sentPush++;
        else if (report.email.status === "sent") counts.sentEmail++;
        else counts.failed++;
      } catch {
        counts.failed++;
      }
    }
    if (users.length < 200) break;
    cursor = users[users.length - 1].id;
  }
  return counts;
}
