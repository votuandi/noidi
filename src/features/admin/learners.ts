import "server-only";
import { requireAdmin } from "../../lib/auth/session";
import { system, withUser, type Db } from "../../lib/db";
import { isUuid } from "../../lib/scoring/score-reports";
import { fetchProgressSummaryWithDb } from "../progress/data";
import {
  computeBetaMetrics,
  formatVnDateString,
  isInactiveForDays,
  type Activity,
  type AdminBetaMetrics,
  type AdminLearnerRow,
  type Signup,
} from "./learners-metrics";

type Result<T> = { kind: "ok"; data: T } | { kind: "error" };
type Options = { now?: Date };
type Account = Omit<AdminLearnerRow, "inactive3d"> & {
  dailyMinutes: number | null;
  timezone: string | null;
};
export type AdminLearnerDetail = {
  learner: Account & { inactive3d: boolean };
  summary: Pick<
    Awaited<ReturnType<typeof fetchProgressSummaryWithDb>>,
    "overview" | "weeks" | "weakPhonemes" | "topListeningErrors" | "hasAnyActivity"
  >;
  isSelf: boolean;
};
export type AdminAccountDeletionLogRow = {
  id: string;
  targetEmailMasked: string;
  actorEmail: string;
  deletedAt: string;
  deletedFiles: number;
  reason: string | null;
};

export async function getAdminBetaMetrics(options?: Options): Promise<Result<AdminBetaMetrics>> {
  await requireAdmin("/admin/dashboard");
  try {
    const [users, activities] = await system((db) =>
      Promise.all([
        db.query<Signup>(`select id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date::text as "signupDate"
        from auth.users`),
        db.query<Activity>(`select user_id as "userId", date::text as date, minutes,
        (minutes > 0 or lessons_done > 0 or sentences_shadowed > 0) as "hasActivity"
        from public.daily_activity`),
      ]),
    );
    return { kind: "ok", data: computeBetaMetrics(users, activities, formatVnDateString(options?.now)) };
  } catch {
    return { kind: "error" };
  }
}

async function accounts(db: Db, today: string, id?: string) {
  return db.query<Account>(
    `
    select u.id, u.email, u.created_at as "joinedAt", p.listen_level as "listenLevel",
      p.speak_level as "speakLevel", p.daily_minutes as "dailyMinutes", p.timezone,
      a.user_id is not null as "isAdmin", greatest(d.last_day, l.last_day)::text as "lastActiveDate",
      coalesce(d.minutes, 0) as "minutes7d", l.done as "lessonsDone"
    from auth.users u
    left join public.profile p on p.user_id = u.id
    left join public.admin_user a on a.user_id = u.id
    cross join lateral (
      select sum(minutes) filter (where date between $1::date - 6 and $1::date) as minutes,
        max(date) filter (where minutes > 0 or lessons_done > 0 or sentences_shadowed > 0) as last_day
      from public.daily_activity where user_id = u.id
    ) d
    cross join lateral (
      select count(*) filter (where completed_at is not null) as done,
        max((updated_at at time zone 'Asia/Ho_Chi_Minh')::date) as last_day
      from public.lesson_progress where user_id = u.id
    ) l
    where $2::uuid is null or u.id = $2
    order by u.email`,
    [today, id ?? null],
  );
}

function learnerRow(row: Account, today: string): AdminLearnerRow {
  const { id, email, joinedAt, listenLevel, speakLevel, lastActiveDate, minutes7d, lessonsDone, isAdmin } = row;
  return {
    id,
    email,
    joinedAt,
    listenLevel,
    speakLevel,
    lastActiveDate,
    minutes7d,
    lessonsDone,
    isAdmin,
    inactive3d: isInactiveForDays(lastActiveDate, today),
  };
}

export async function listAdminLearners(options?: Options): Promise<Result<AdminLearnerRow[]>> {
  await requireAdmin("/admin/learners");
  try {
    const today = formatVnDateString(options?.now);
    const rows = await system((db) => accounts(db, today));
    return { kind: "ok", data: rows.map((row) => learnerRow(row, today)) };
  } catch {
    return { kind: "error" };
  }
}

export async function getAdminLearnerDetail(
  userId: string,
  options?: Options,
): Promise<Result<AdminLearnerDetail> | { kind: "not-found" }> {
  const admin = await requireAdmin(`/admin/learners/${userId}`);
  if (!isUuid(userId)) return { kind: "not-found" };
  try {
    const today = formatVnDateString(options?.now);
    const data = await system(async (db) => {
      const [row] = await accounts(db, today, userId);
      if (!row) return null;
      const { overview, weeks, weakPhonemes, topListeningErrors, hasAnyActivity } =
        await fetchProgressSummaryWithDb(db, userId, options);
      return {
        learner: { ...learnerRow(row, today), dailyMinutes: row.dailyMinutes, timezone: row.timezone },
        summary: {
          overview: {
            minutesThisWeek: overview.minutesThisWeek,
            dailyGoalMinutes: overview.dailyGoalMinutes,
            weeklyGoalMinutes: overview.weeklyGoalMinutes,
            lessonsDoneThisWeek: overview.lessonsDoneThisWeek,
            lessonsDoneTotal: overview.lessonsDoneTotal,
            sentencesShadowedThisWeek: overview.sentencesShadowedThisWeek,
            streakDays: overview.streakDays,
          },
          weeks: weeks.map((w) => ({
            weekStart: w.weekStart,
            label: w.label,
            minutes: w.minutes,
            listeningAvg: w.listeningAvg,
            pronunciationAvg: w.pronunciationAvg,
            errorGroupRates: w.errorGroupRates,
          })),
          weakPhonemes: weakPhonemes.map((p) => ({
            phoneme: p.phoneme,
            attempts: p.attempts,
            avgScore: p.avgScore,
            weeklyTrend: p.weeklyTrend,
            delta4w: p.delta4w,
          })),
          topListeningErrors: topListeningErrors.map((e) => ({
            group: e.group,
            totalErrors: e.totalErrors,
            accuracyRate: e.accuracyRate,
            delta4w: e.delta4w,
          })),
          hasAnyActivity,
        },
        isSelf: admin.id === row.id,
      };
    });
    return data ? { kind: "ok", data } : { kind: "not-found" };
  } catch {
    return { kind: "error" };
  }
}

export async function listAdminAccountDeletionLogs(limit = 20): Promise<Result<AdminAccountDeletionLogRow[]>> {
  const admin = await requireAdmin("/admin/learners");
  try {
    const data = await withUser(admin, (db) =>
      db.query<AdminAccountDeletionLogRow>(
        `
      select id, target_email_masked as "targetEmailMasked", actor_email as "actorEmail",
        deleted_at as "deletedAt", deleted_files as "deletedFiles", reason
      from public.admin_account_deletion_log order by deleted_at desc limit $1`,
        [limit],
      ),
    );
    return { kind: "ok", data };
  } catch {
    return { kind: "error" };
  }
}
