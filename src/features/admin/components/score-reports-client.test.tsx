import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { adminCopy } from "../../../content/admin";
import {
  collectAvailablePhonemes,
  filterScoreReports,
  type AdminScoreReportDetail,
  type AdminScoreReportSummary,
} from "../../../lib/scoring/score-reports";

vi.mock("../../../app/admin/score-reports/actions", () => ({
  getScoreReportDetailAction: vi.fn(),
  updateScoreReportAction: vi.fn(),
}));

import {
  applyUpdatedReportToList,
  loadScoreReportDetail,
  saveScoreReportUpdate,
  ScoreReportsClient,
} from "./score-reports-client";

const REPORT_1_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_2_ID = "22222222-2222-4222-8222-222222222222";

const SUMMARY_1: AdminScoreReportSummary = {
  id: REPORT_1_ID,
  attemptId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  reason: "correct_marked_wrong",
  note: "Đọc rõ âm /θ/",
  status: "new",
  adminNote: null,
  phonemes: ["θ", "s"],
  createdAt: "2026-12-20T09:15:00.000Z",
  reviewedAt: null,
  lessonId: "33333333-3333-4333-8333-333333333333",
  lessonTitle: "Standup Delay",
  lessonCefr: "B1",
  segmentId: "s1",
  referenceText: "Thanks for the update.",
  overall: 74,
  hasRecording: true,
};

const SUMMARY_2: AdminScoreReportSummary = {
  id: REPORT_2_ID,
  attemptId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  reason: "wrong_not_caught",
  note: null,
  status: "reviewed",
  adminNote: "Đã xem",
  phonemes: ["r"],
  createdAt: "2026-12-19T14:00:00.000Z",
  reviewedAt: "2026-12-19T15:00:00.000Z",
  lessonId: "33333333-3333-4333-8333-333333333333",
  lessonTitle: "Standup Delay",
  lessonCefr: "B1",
  segmentId: "s2",
  referenceText: "We are ready to deploy.",
  overall: 88,
  hasRecording: false,
};

const DETAIL_1: AdminScoreReportDetail = {
  ...SUMMARY_1,
  recordingUrl: "/media/recordings/u1/clip.wav?expires=99999&sig=abc",
  assessment: {
    provider: "azure",
    referenceText: "Thanks for the update.",
    locale: "en-US",
    overall: 74,
    accuracy: 70,
    fluency: 78,
    completeness: 100,
    prosody: 75,
    words: [
      {
        index: 0,
        word: "Thanks",
        score: 62,
        errorType: "mispronunciation",
        startMs: 0,
        endMs: 350,
        phonemes: [{ phoneme: "θ", score: 45 }],
      },
    ],
    latencyMs: 220,
    audioSeconds: 1.6,
  },
  threshold: { good: 80, warn: 60 },
  levelKey: "B1",
};

describe("ScoreReportsClient", () => {
  it("renders empty state when there are no reports", () => {
    const html = renderToStaticMarkup(
      <ScoreReportsClient initialReports={[]} initialDetail={null} />,
    );
    expect(html).toContain(adminCopy.scoreReportsPage.emptyAll);
  });

  it("renders filter controls, report list, audio player, and PronunciationFeedback", () => {
    const html = renderToStaticMarkup(
      <ScoreReportsClient
        initialReports={[SUMMARY_1, SUMMARY_2]}
        initialDetail={DETAIL_1}
      />,
    );

    expect(html).toContain(adminCopy.scoreReportsPage.statuses.all);
    expect(html).toContain(adminCopy.scoreReportsPage.statuses.new);
    expect(html).toContain(adminCopy.scoreReportsPage.statuses.reviewed);
    expect(html).toContain("/θ/");
    expect(html).toContain("/r/");
    expect(html).toContain('lang="en"');
    expect(html).toContain("Thanks for the update.");
    expect(html).toContain('aria-label="Bản ghi của người học"');
    expect(html).toContain("/media/recordings/u1/clip.wav?expires=99999&amp;sig=abc");
    expect(html).toContain(adminCopy.scoreReportsPage.markReviewed);
  });

  it("renders clear notice when recording is missing or expired", () => {
    const expiredDetail: AdminScoreReportDetail = {
      ...DETAIL_1,
      hasRecording: false,
      recordingUrl: null,
    };
    const html = renderToStaticMarkup(
      <ScoreReportsClient
        initialReports={[SUMMARY_1]}
        initialDetail={expiredDetail}
      />,
    );
    expect(html).toContain(adminCopy.scoreReportsPage.noRecording);
    expect(html).not.toContain('aria-label="Bản ghi của người học"');
  });

  it("filters reports by status, reason, and phoneme", () => {
    const list = [SUMMARY_1, SUMMARY_2];
    expect(collectAvailablePhonemes(list)).toEqual(["r", "s", "θ"]);
    expect(filterScoreReports(list, { status: "new" }).map((r) => r.id)).toEqual([
      REPORT_1_ID,
    ]);
    expect(
      filterScoreReports(list, { reason: "wrong_not_caught" }).map((r) => r.id),
    ).toEqual([REPORT_2_ID]);
    expect(filterScoreReports(list, { phoneme: "θ" }).map((r) => r.id)).toEqual([
      REPORT_1_ID,
    ]);
  });

  it("loads report detail and updates status/note in list state", async () => {
    const detailAction = vi.fn().mockResolvedValue({ ok: true, detail: DETAIL_1 });
    const loaded = await loadScoreReportDetail(REPORT_1_ID, detailAction);
    expect(loaded).toEqual({ ok: true, detail: DETAIL_1 });

    const reviewedDetail: AdminScoreReportDetail = {
      ...DETAIL_1,
      status: "reviewed",
      adminNote: "Đã kiểm tra âm /θ/",
      reviewedAt: "2026-12-20T10:30:00.000Z",
    };
    const updateAction = vi
      .fn()
      .mockResolvedValue({ ok: true, report: reviewedDetail });

    const saved = await saveScoreReportUpdate(
      { id: REPORT_1_ID, status: "reviewed", adminNote: "Đã kiểm tra âm /θ/" },
      updateAction,
    );
    expect(saved).toEqual({ ok: true, report: reviewedDetail });

    const nextList = applyUpdatedReportToList([SUMMARY_1, SUMMARY_2], reviewedDetail);
    expect(nextList[0]).toMatchObject({
      id: REPORT_1_ID,
      status: "reviewed",
      adminNote: "Đã kiểm tra âm /θ/",
      reviewedAt: "2026-12-20T10:30:00.000Z",
    });
    expect(nextList[1]?.id).toBe(REPORT_2_ID);
  });
});
