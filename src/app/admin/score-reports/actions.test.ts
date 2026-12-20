import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminScoreReportDetail } from "../../../lib/scoring/score-reports";

const {
  requireAdminMock,
  revalidatePathMock,
  getAdminScoreReportDetailMock,
  updateAdminScoreReportMock,
} = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  getAdminScoreReportDetailMock: vi.fn(),
  updateAdminScoreReportMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("../../../lib/auth/session", () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock("../../../features/admin/score-reports", () => ({
  getAdminScoreReportDetail: getAdminScoreReportDetailMock,
  updateAdminScoreReport: updateAdminScoreReportMock,
}));

import { getScoreReportDetailAction, updateScoreReportAction } from "./actions";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_DETAIL: AdminScoreReportDetail = {
  id: REPORT_ID,
  attemptId: "22222222-2222-4222-8222-222222222222",
  reason: "correct_marked_wrong",
  note: null,
  status: "reviewed",
  adminNote: "Đã kiểm tra",
  phonemes: ["θ"],
  createdAt: "2026-12-20T09:15:00.000Z",
  reviewedAt: "2026-12-20T10:00:00.000Z",
  lessonId: "33333333-3333-4333-8333-333333333333",
  lessonTitle: "Standup Delay",
  lessonCefr: "B1",
  segmentId: "s1",
  referenceText: "Thanks for the update.",
  overall: 74,
  hasRecording: true,
  recordingUrl: "/media/recordings/u1/clip.wav?expires=999&sig=abc",
  assessment: {
    provider: "azure",
    referenceText: "Thanks for the update.",
    locale: "en-US",
    overall: 74,
    accuracy: 72,
    fluency: 78,
    completeness: 100,
    prosody: 75,
    words: [],
    latencyMs: 250,
    audioSeconds: 1.5,
  },
  threshold: { good: 80, warn: 60 },
  levelKey: "B1",
};

describe("admin score-reports Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminMock.mockResolvedValue({
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      email: "admin@test.local",
    });
  });

  it("blocks non-admin callers via requireAdmin", async () => {
    requireAdminMock.mockRejectedValue(new Error("NEXT_REDIRECT:/login"));

    await expect(getScoreReportDetailAction(REPORT_ID)).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    await expect(
      updateScoreReportAction({ id: REPORT_ID, status: "reviewed", adminNote: null }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(getAdminScoreReportDetailMock).not.toHaveBeenCalled();
    expect(updateAdminScoreReportMock).not.toHaveBeenCalled();
  });

  it("validates UUID on getScoreReportDetailAction and returns detail", async () => {
    expect(await getScoreReportDetailAction("bad-id")).toEqual({
      ok: false,
      message: "Mã báo cáo không hợp lệ.",
    });

    getAdminScoreReportDetailMock.mockResolvedValueOnce(null);
    expect(await getScoreReportDetailAction(REPORT_ID)).toEqual({
      ok: false,
      message: "Không tìm thấy báo cáo.",
    });

    getAdminScoreReportDetailMock.mockResolvedValueOnce(SAMPLE_DETAIL);
    expect(await getScoreReportDetailAction(REPORT_ID)).toEqual({
      ok: true,
      detail: SAMPLE_DETAIL,
    });
  });

  it("validates input on updateScoreReportAction, updates DB, and revalidates path", async () => {
    expect(
      await updateScoreReportAction({
        id: "not-a-uuid",
        status: "reviewed",
        adminNote: null,
      }),
    ).toEqual({ ok: false, message: "Mã báo cáo không hợp lệ." });

    expect(
      await updateScoreReportAction({
        id: REPORT_ID,
        status: "reviewed",
        adminNote: "a".repeat(1001),
      }),
    ).toMatchObject({ ok: false });

    updateAdminScoreReportMock.mockResolvedValueOnce(SAMPLE_DETAIL);
    const result = await updateScoreReportAction({
      id: REPORT_ID,
      status: "reviewed",
      adminNote: "  Đã kiểm tra  ",
    });

    expect(updateAdminScoreReportMock).toHaveBeenCalledWith(REPORT_ID, {
      status: "reviewed",
      adminNote: "Đã kiểm tra",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/score-reports");
    expect(result).toEqual({ ok: true, report: SAMPLE_DETAIL });
  });
});
