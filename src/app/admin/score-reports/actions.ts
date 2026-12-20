"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/auth/session";
import {
  isUuid,
  validateAdminUpdateScoreReportInput,
  type AdminScoreReportDetail,
  type ScoreReportStatus,
} from "../../../lib/scoring/score-reports";
import {
  getAdminScoreReportDetail,
  updateAdminScoreReport,
} from "../../../features/admin/score-reports";

export type GetScoreReportDetailActionResult =
  | { ok: true; detail: AdminScoreReportDetail }
  | { ok: false; message: string };

export type UpdateScoreReportActionResult =
  | { ok: true; report: AdminScoreReportDetail }
  | { ok: false; message: string };

export async function getScoreReportDetailAction(
  reportId: string,
): Promise<GetScoreReportDetailActionResult> {
  await requireAdmin("/admin/score-reports");

  if (!isUuid(reportId)) {
    return { ok: false, message: "Mã báo cáo không hợp lệ." };
  }

  const detail = await getAdminScoreReportDetail(reportId);
  if (!detail) {
    return { ok: false, message: "Không tìm thấy báo cáo." };
  }

  return { ok: true, detail };
}

export async function updateScoreReportAction(input: {
  id: string;
  status: ScoreReportStatus;
  adminNote: string | null;
}): Promise<UpdateScoreReportActionResult> {
  await requireAdmin("/admin/score-reports");

  if (!isUuid(input?.id)) {
    return { ok: false, message: "Mã báo cáo không hợp lệ." };
  }

  const validated = validateAdminUpdateScoreReportInput(input);
  if (!validated.ok) {
    return { ok: false, message: validated.message };
  }

  const report = await updateAdminScoreReport(input.id, validated.value);
  if (!report) {
    return { ok: false, message: "Không tìm thấy báo cáo." };
  }

  revalidatePath("/admin/score-reports");
  return { ok: true, report };
}
