"use server";

import { habitsCopy } from "@/content/habits";
import {
  isValidTimezone,
  parseDailyMinutes,
  parseReminderTime,
} from "@/features/habits/config";
import { revalidatePath } from "next/cache";
import { shadowingCopy } from "@/content/shadowing";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";

export type UpdateShadowBlindGateResult =
  { ok: true; requirePass: boolean } | { ok: false; message: string };

export async function updateShadowBlindGateAction(
  requirePass: boolean,
): Promise<UpdateShadowBlindGateResult> {
  const user = await requireUser("/settings");
  const normalized = Boolean(requirePass);

  try {
    await withUser(user, async (db) => {
      await db.query(
        `insert into public.profile (user_id, shadow_blind_require_pass)
         values ($1, $2)
         on conflict (user_id)
         do update set shadow_blind_require_pass = excluded.shadow_blind_require_pass`,
        [user.id, normalized],
      );
    });
  } catch {
    return { ok: false, message: shadowingCopy.settings.saveError };
  }

  revalidatePath("/settings");
  return { ok: true, requirePass: normalized };
}

export type HabitInput = {
  dailyMinutes: number;
  timezone: string;
  reminderEnabled: boolean;
  reminderTime: string;
};
export async function updateHabitSettingsAction(input: HabitInput) {
  const user = await requireUser("/settings");
  const goal = parseDailyMinutes(input?.dailyMinutes);
  const time = parseReminderTime(input?.reminderTime);
  if (
    !goal ||
    !isValidTimezone(input.timezone) ||
    typeof input.reminderEnabled !== "boolean" ||
    (input.reminderEnabled && !time)
  )
    return { ok: false, message: habitsCopy.invalid };
  try {
    await withUser(user, (db) =>
      db.query(
        `insert into public.profile(user_id,daily_minutes,timezone,reminder_enabled,reminder_time) values($1,$2,$3,$4,$5)
 on conflict(user_id) do update set daily_minutes=excluded.daily_minutes,timezone=excluded.timezone,reminder_enabled=excluded.reminder_enabled,reminder_time=excluded.reminder_time`,
        [user.id, goal, input.timezone, input.reminderEnabled, time],
      ),
    );
  } catch {
    return { ok: false, message: habitsCopy.error };
  }
  revalidatePath("/settings");
  revalidatePath("/progress");
  return { ok: true, message: habitsCopy.saved };
}
