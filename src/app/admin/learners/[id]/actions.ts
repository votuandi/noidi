"use server";

import { revalidatePath } from "next/cache";
import { adminCopy } from "../../../../content/admin";
import {
  maskEmailForAudit,
  normalizeEmailConfirm,
  sanitizeAuditReason,
} from "../../../../features/admin/learners-metrics";
import { requireAdmin } from "../../../../lib/auth/session";
import { system } from "../../../../lib/db";
import { deleteUserAccount } from "../../../../lib/privacy/account";
import { isUuid } from "../../../../lib/scoring/score-reports";

const copy = adminCopy.learnersPage;
type Target = { id: string; email: string; isAdmin: boolean };

export async function deleteLearnerAccountAction(input: {
  userId: string;
  confirmEmail: string;
  reason?: string | null;
}): Promise<{ ok: true; deletedFiles: number } | { ok: false; message: string }> {
  const admin = await requireAdmin("/admin/learners");
  if (!isUuid(input?.userId)) return { ok: false, message: copy.invalid };
  if (input.userId.toLowerCase() === admin.id.toLowerCase()) return { ok: false, message: copy.self };
  if (input.reason != null && typeof input.reason !== "string") return { ok: false, message: copy.failed };
  const reason = input.reason?.trim() || null;
  if (reason && reason.length > 200) return { ok: false, message: copy.tooLong };

  let deletedFiles: number;
  try {
    const target = await system((db) =>
      db.one<Target>(
        `
      select u.id, u.email, a.user_id is not null as "isAdmin"
      from auth.users u left join public.admin_user a on a.user_id=u.id
      where u.id=$1`,
        [input.userId],
      ),
    );
    if (!target) return { ok: false, message: copy.missing };
    if (target.isAdmin) return { ok: false, message: copy.otherAdmin };
    if (
      typeof input.confirmEmail !== "string" ||
      !input.confirmEmail.trim() ||
      normalizeEmailConfirm(input.confirmEmail) !== normalizeEmailConfirm(target.email)
    )
      return { ok: false, message: copy.mismatch };

    const maskedEmail = maskEmailForAudit(target.email);
    const safeReason = sanitizeAuditReason(reason, target.email);
    if (safeReason && safeReason.length > 200) return { ok: false, message: copy.tooLong };

    let deletedRow = false;
    ({ deletedFiles } = await deleteUserAccount(
      { id: target.id },
      {
        onDelete: async (db, initialDeletedFiles) => {
          deletedRow = true;
          await db.query(
            `
          insert into public.admin_account_deletion_log
            (target_user_id,target_email_masked,actor_id,actor_email,reason,deleted_files)
          values ($1,$2,$3,$4,$5,$6)`,
            [target.id, maskedEmail, admin.id, admin.email, safeReason, initialDeletedFiles],
          );
        },
      },
    ));
    if (!deletedRow) return { ok: false, message: copy.missing };
  } catch {
    return { ok: false, message: copy.failed };
  }

  revalidatePath("/admin/learners");
  revalidatePath("/admin/dashboard");
  return { ok: true, deletedFiles };
}
