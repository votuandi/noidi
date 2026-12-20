"use server";

import { revalidatePath } from "next/cache";
import { shadowingCopy } from "@/content/shadowing";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";

export type UpdateShadowBlindGateResult =
  | { ok: true; requirePass: boolean }
  | { ok: false; message: string };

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
