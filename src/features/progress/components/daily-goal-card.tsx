import { CircleCheck, Flame } from "lucide-react";
import Link from "next/link";
import { habitsCopy as c } from "../../../content/habits";
import type { ProgressOverview } from "../metrics";

export function DailyGoalCard({
  todayMinutes = 0,
  dailyGoalMinutes,
  todayGoalMet = false,
  streakDays,
  restDayUsedThisWeek,
}: Pick<
  ProgressOverview,
  | "todayMinutes"
  | "dailyGoalMinutes"
  | "todayGoalMet"
  | "streakDays"
  | "restDayUsedThisWeek"
>) {
  const value = Math.min(todayMinutes, dailyGoalMinutes);
  return (
    <section
      className={`rounded-3xl bg-mist p-6 sm:p-8 ${todayGoalMet ? "ring-2 ring-good/40" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto font-display text-2xl font-bold text-ink">
          {c.today}
        </h2>
        <p className="font-bold tabular-nums text-ink">
          {todayMinutes} / {c.minutes(dailyGoalMinutes)}
        </p>
        {todayGoalMet ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-3 py-1 text-sm font-semibold text-good">
            <CircleCheck aria-hidden className="size-4" />
            {c.met}
          </span>
        ) : (
          <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-azure">
            {c.left(dailyGoalMinutes - todayMinutes)}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={c.today}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={dailyGoalMinutes}
        aria-valuetext={c.minutes(todayMinutes)}
        className="my-5 h-3.5 overflow-hidden rounded-full bg-white"
      >
        <div
          style={{ width: (value / dailyGoalMinutes) * 100 + "%" }}
          className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${todayGoalMet ? "bg-good" : "bg-azure"}`}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 font-semibold text-ink">
          <Flame className="size-5 text-tangerine" aria-hidden />
          {c.streak(streakDays)}
        </span>
        {restDayUsedThisWeek ? c.used : c.rest}
        <Link
          href="/settings"
          className="inline-flex min-h-11 items-center font-semibold text-azure hover:underline sm:ml-auto"
        >
          {c.change}
        </Link>
      </div>
    </section>
  );
}
