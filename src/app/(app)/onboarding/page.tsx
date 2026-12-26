import { Suspense } from "react";
import { placementCopy } from "@/content/placement";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import {
  isValidTimezone,
  parseDailyMinutes,
  parseReminderTime,
} from "@/features/habits/config";
import { parseLearningGoal } from "@/features/placement/config";
import {
  OnboardingFlow,
  type OnboardingInitialValues,
} from "@/features/placement/components/onboarding-flow";

export const metadata = {
  title: `${placementCopy.onboarding.pageTitle} – NóiĐi`,
};

async function OnboardingContent() {
  const user = await requireUser("/onboarding");
  const profile = await withUser(user, (db) =>
    db.one<{
      goal: string | null;
      daily_minutes: number | null;
      reminder_enabled: boolean | null;
      reminder_time: string | null;
      timezone: string | null;
    }>(
      `select goal, daily_minutes, reminder_enabled, reminder_time::text, timezone
       from public.profile
       where user_id = $1`,
      [user.id],
    ),
  ).catch(() => null);

  const initial: OnboardingInitialValues = {
    goal: parseLearningGoal(profile?.goal) ?? "meetings_work",
    dailyMinutes: parseDailyMinutes(profile?.daily_minutes) ?? 15,
    reminderEnabled: profile?.reminder_enabled === true,
    reminderTime: parseReminderTime(profile?.reminder_time) ?? "20:00",
    timezone: isValidTimezone(profile?.timezone) ? profile.timezone : "Asia/Ho_Chi_Minh",
  };

  return <OnboardingFlow initial={initial} />;
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div
          className="mx-auto h-64 max-w-2xl animate-pulse rounded-3xl bg-mist motion-reduce:animate-none"
          aria-hidden
        />
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
