"use server";

import { placementCopy } from "@/content/placement";
import { habitsCopy } from "@/content/habits";
import {
  isValidTimezone,
  parseDailyMinutes,
  parseReminderTime,
} from "@/features/habits/config";
import {
  parseCefrLevel,
  parseLearningGoal,
  type CefrLevel,
  type LearningGoal,
} from "@/features/placement/config";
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
  revalidatePath("/today");
  return { ok: true, message: habitsCopy.saved };
}

export type LearningProfileInput = {
  listenLevel: string;
  speakLevel: string;
  goal: string | null;
};

export type UpdateLearningProfileResult =
  | {
      ok: true;
      listenLevel: CefrLevel;
      speakLevel: CefrLevel;
      goal: LearningGoal | null;
      message: string;
    }
  | { ok: false; message: string };

export async function updateLearningProfileAction(
  input: LearningProfileInput,
): Promise<UpdateLearningProfileResult> {
  const user = await requireUser("/settings");
  const listenLevel = parseCefrLevel(input?.listenLevel);
  const speakLevel = parseCefrLevel(input?.speakLevel);

  let goal: LearningGoal | null = null;
  if (input?.goal !== null && input?.goal !== undefined && input?.goal !== "") {
    const parsedGoal = parseLearningGoal(input.goal);
    if (!parsedGoal) {
      return { ok: false, message: "Mục tiêu học không hợp lệ." };
    }
    goal = parsedGoal;
  }

  if (!listenLevel || !speakLevel) {
    return { ok: false, message: "Trình độ nghe hoặc nói không hợp lệ." };
  }

  try {
    await withUser(user, (db) =>
      db.query(
        `insert into public.profile (user_id, listen_level, speak_level, goal)
         values ($1, $2, $3, $4)
         on conflict (user_id) do update set
           listen_level = excluded.listen_level,
           speak_level = excluded.speak_level,
           goal = excluded.goal`,
        [user.id, listenLevel, speakLevel, goal],
      ),
    );
  } catch {
    return { ok: false, message: "Không lưu được trình độ và mục tiêu. Thử lại sau." };
  }

  revalidatePath("/settings");
  revalidatePath("/library");
  revalidatePath("/today");
  return {
    ok: true,
    listenLevel,
    speakLevel,
    goal,
    message: placementCopy.settings.savedNotice,
  };
}
