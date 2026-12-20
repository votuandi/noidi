"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/auth/session";
import {
  findOverlappingRules,
  validateErrorRuleInput,
  type ErrorRuleDraftInput,
  type ErrorRuleStatus,
  type RuleOverlapWarning,
  type VnErrorRuleRecord,
} from "../../../lib/scoring/error-rules";
import {
  createAdminErrorRule,
  deleteAdminErrorRule,
  getAdminErrorRuleById,
  listAdminErrorRules,
  setAdminErrorRuleStatus,
  updateAdminErrorRule,
} from "../../../features/admin/error-rules";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SaveErrorRuleActionResult =
  | { ok: true; rule: VnErrorRuleRecord; overlaps: RuleOverlapWarning[] }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

export type SetErrorRuleStatusActionResult =
  | { ok: true; rule: VnErrorRuleRecord }
  | { ok: false; message: string };

export type DeleteErrorRuleActionResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

function isPgErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

export async function saveErrorRuleAction(
  payload: ErrorRuleDraftInput,
): Promise<SaveErrorRuleActionResult> {
  await requireAdmin("/admin/error-rules");

  const isUpdate = Boolean(payload.id);
  if (isUpdate && !UUID_PATTERN.test(payload.id!)) {
    return { ok: false, message: "Mã luật không hợp lệ." };
  }

  const validated = validateErrorRuleInput(payload);
  if (!validated.ok) {
    return {
      ok: false,
      message: validated.message,
      fieldErrors: validated.fieldErrors,
    };
  }

  const existingRules = await listAdminErrorRules();
  const overlaps = findOverlappingRules(validated.value.match, existingRules, payload.id);

  try {
    const saved = isUpdate
      ? await updateAdminErrorRule(payload.id!, validated.value)
      : await createAdminErrorRule(validated.value);

    if (!saved) {
      return { ok: false, message: "Không tìm thấy luật cần cập nhật." };
    }

    revalidatePath("/admin/error-rules");
    return { ok: true, rule: saved, overlaps };
  } catch (error) {
    if (isPgErrorCode(error, "23505")) {
      return {
        ok: false,
        message: "Slug này đã tồn tại. Hãy đổi sang slug khác.",
        fieldErrors: { slug: "Slug đã được dùng bởi luật khác." },
      };
    }
    if (isPgErrorCode(error, "23514")) {
      return { ok: false, message: "Dữ liệu không đạt ràng buộc cơ sở dữ liệu." };
    }
    return { ok: false, message: "Không lưu được luật. Hãy thử lại sau." };
  }
}

export async function setErrorRuleStatusAction(payload: {
  id: string;
  status: ErrorRuleStatus;
}): Promise<SetErrorRuleStatusActionResult> {
  await requireAdmin("/admin/error-rules");

  if (!UUID_PATTERN.test(payload.id)) {
    return { ok: false, message: "Mã luật không hợp lệ." };
  }
  if (payload.status !== "draft" && payload.status !== "approved") {
    return { ok: false, message: "Trạng thái không hợp lệ." };
  }

  const current = await getAdminErrorRuleById(payload.id);
  if (!current) {
    return { ok: false, message: "Không tìm thấy luật lỗi phát âm." };
  }

  if (payload.status === "approved") {
    const validated = validateErrorRuleInput({
      id: current.id,
      slug: current.slug,
      priority: current.priority,
      match: current.match,
      titleVi: current.titleVi,
      explainVi: current.explainVi,
      tipVi: current.tipVi,
      minimalPairs: current.minimalPairs,
      drills: current.drills,
    });
    if (!validated.ok) {
      return {
        ok: false,
        message: `Chưa thể duyệt luật: ${validated.message}`,
      };
    }
    if (!current.drills.every((drill) => Boolean(drill.audioPath))) {
      return {
        ok: false,
        message: "Cần tạo audio cho đủ 3 câu luyện trước khi duyệt luật.",
      };
    }
  }

  const updated = await setAdminErrorRuleStatus(payload.id, payload.status);
  if (!updated) {
    return { ok: false, message: "Không cập nhật được trạng thái luật." };
  }

  revalidatePath("/admin/error-rules");
  return { ok: true, rule: updated };
}

export async function deleteErrorRuleAction(payload: {
  id: string;
}): Promise<DeleteErrorRuleActionResult> {
  await requireAdmin("/admin/error-rules");

  if (!UUID_PATTERN.test(payload.id)) {
    return { ok: false, message: "Mã luật không hợp lệ." };
  }

  const deleted = await deleteAdminErrorRule(payload.id);
  if (!deleted) {
    return { ok: false, message: "Không tìm thấy luật cần xóa." };
  }

  revalidatePath("/admin/error-rules");
  return { ok: true, id: payload.id };
}
