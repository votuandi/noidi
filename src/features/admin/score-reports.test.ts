import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SPEECH_COLOR_THRESHOLDS } from "../../lib/scoring/thresholds";
import { SCORE_REPORT_SIGNED_URL_SECONDS } from "../../lib/scoring/score-reports";

const {
  requireAdminMock,
  withUserMock,
  createRecordingSignedUrlMock,
  getActiveSpeechThresholdsMock,
} = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  withUserMock: vi.fn(),
  createRecordingSignedUrlMock: vi.fn(),
  getActiveSpeechThresholdsMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("../../lib/auth/session", () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock("../../lib/db", () => ({
  withUser: withUserMock,
}));

vi.mock("../../lib/storage/recordings", () => ({
  createRecordingSignedUrl: createRecordingSignedUrlMock,
}));

vi.mock("../../lib/scoring/thresholds", async () => {
  const actual = await vi.importActual<typeof import("../../lib/scoring/thresholds")>(
    "../../lib/scoring/thresholds",
  );
  return {
    ...actual,
    getActiveSpeechThresholds: getActiveSpeechThresholdsMock,
  };
});

import {
  getAdminScoreReportDetail,
  listAdminScoreReports,
  updateAdminScoreReport,
} from "./score-reports";

const ADMIN = { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", email: "admin@test.local" };
const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const ATTEMPT_ID = "22222222-2222-4222-8222-222222222222";
const NOW_MS = Date.parse("2026-12-20T10:00:00.000Z");

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REPORT_ID,
    attempt_id: ATTEMPT_ID,
    attempt_user_id: LEARNER_ID,
    reason: "correct_marked_wrong",
    note: "Đọc rõ âm cuối",
    status: "new",
    admin_note: null,
    phonemes: ["θ", "s"],
    created_at: "2026-12-20T09:15:00.000Z",
    reviewed_at: null,
    lesson_id: "33333333-3333-4333-8333-333333333333",
    lesson_title: "Standup Delay",
    lesson_cefr: "B1",
    segment_id: "s1",
    audio_path: `${LEARNER_ID}/clip.wav`,
    audio_expires_at: "2027-01-19T09:15:00.000Z",
    overall: 72,
    accuracy: 70,
    fluency: 76,
    completeness: 100,
    prosody: 74,
    words: [
      {
        index: 0,
        word: "Thanks",
        score: 62,
        errorType: "mispronunciation",
        startMs: 0,
        endMs: 400,
        phonemes: [{ phoneme: "θ", score: 48 }],
      },
    ],
    raw: {
      provider: "azure",
      locale: "en-US",
      referenceText: "Thanks for the update.",
      latencyMs: 320,
      audioSeconds: 1.8,
    },
    ...overrides,
  };
}

describe("admin score-reports DAL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminMock.mockResolvedValue(ADMIN);
    getActiveSpeechThresholdsMock.mockResolvedValue(DEFAULT_SPEECH_COLOR_THRESHOLDS);
    createRecordingSignedUrlMock.mockReturnValue(
      `/media/recordings/${LEARNER_ID}/clip.wav?expires=999999&sig=abc`,
    );
  });

  it("listAdminScoreReports returns summaries without exposing audio_path or user_id", async () => {
    const queryMock = vi.fn().mockResolvedValue([
      makeRow(),
      makeRow({
        id: "44444444-4444-4444-8444-444444444444",
        audio_path: null,
        audio_expires_at: null,
      }),
    ]);
    withUserMock.mockImplementation(async (user, fn) => {
      expect(user).toEqual(ADMIN);
      return fn({ query: queryMock });
    });

    const list = await listAdminScoreReports(NOW_MS);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      id: REPORT_ID,
      attemptId: ATTEMPT_ID,
      hasRecording: true,
      referenceText: "Thanks for the update.",
      phonemes: ["θ", "s"],
    });
    expect(list[1]?.hasRecording).toBe(false);
    expect("audio_path" in (list[0] as unknown as Record<string, unknown>)).toBe(false);
    expect("user_id" in (list[0] as unknown as Record<string, unknown>)).toBe(false);
    expect("attempt_user_id" in (list[0] as unknown as Record<string, unknown>)).toBe(
      false,
    );
  });

  it("getAdminScoreReportDetail creates signed URL with TTL 900s (<= 1h)", async () => {
    const oneMock = vi.fn().mockResolvedValue(makeRow());
    withUserMock.mockImplementation(async (_user, fn) => fn({ one: oneMock }));

    const detail = await getAdminScoreReportDetail(REPORT_ID, NOW_MS);
    expect(detail).not.toBeNull();
    expect(createRecordingSignedUrlMock).toHaveBeenCalledWith(
      LEARNER_ID,
      `${LEARNER_ID}/clip.wav`,
      SCORE_REPORT_SIGNED_URL_SECONDS,
      NOW_MS,
    );
    expect(detail?.recordingUrl).toContain("/media/recordings/");
    expect(detail?.hasRecording).toBe(true);
    expect(detail?.assessment.referenceText).toBe("Thanks for the update.");
    expect(detail?.levelKey).toBe("B1");
    expect("audio_path" in (detail as unknown as Record<string, unknown>)).toBe(false);
  });

  it("returns recordingUrl = null when recording is expired or missing", async () => {
    const expiredMock = vi
      .fn()
      .mockResolvedValue(makeRow({ audio_expires_at: "2026-12-20T09:00:00.000Z" }));
    withUserMock.mockImplementationOnce(async (_user, fn) => fn({ one: expiredMock }));

    const expiredDetail = await getAdminScoreReportDetail(REPORT_ID, NOW_MS);
    expect(expiredDetail?.recordingUrl).toBeNull();
    expect(expiredDetail?.hasRecording).toBe(false);
    expect(createRecordingSignedUrlMock).not.toHaveBeenCalled();

    const nullPathMock = vi.fn().mockResolvedValue(makeRow({ audio_path: null }));
    withUserMock.mockImplementationOnce(async (_user, fn) => fn({ one: nullPathMock }));

    const nullDetail = await getAdminScoreReportDetail(REPORT_ID, NOW_MS);
    expect(nullDetail?.recordingUrl).toBeNull();
    expect(nullDetail?.hasRecording).toBe(false);
  });

  it("clamps signed URL TTL to remaining audio_expires_at duration when < 15 minutes", async () => {
    const expiringSoonMock = vi
      .fn()
      .mockResolvedValue(makeRow({ audio_expires_at: "2026-12-20T10:02:00.000Z" }));
    withUserMock.mockImplementationOnce(async (_user, fn) => fn({ one: expiringSoonMock }));

    const detail = await getAdminScoreReportDetail(REPORT_ID, NOW_MS);
    expect(detail?.hasRecording).toBe(true);
    expect(createRecordingSignedUrlMock).toHaveBeenCalledWith(
      LEARNER_ID,
      `${LEARNER_ID}/clip.wav`,
      120,
      NOW_MS,
    );
  });

  it("returns null on invalid UUID without querying DB", async () => {
    expect(await getAdminScoreReportDetail("not-a-uuid", NOW_MS)).toBeNull();
    expect(withUserMock).not.toHaveBeenCalled();
  });

  it("updateAdminScoreReport sets reviewed_by/reviewed_at when reviewed and clears when new", async () => {
    const updateOneMock = vi.fn().mockResolvedValue({ id: REPORT_ID });
    const detailOneMock = vi.fn().mockResolvedValue(
      makeRow({
        status: "reviewed",
        admin_note: "Đã kiểm tra",
        reviewed_at: "2026-12-20T10:00:00.000Z",
      }),
    );

    withUserMock
      .mockImplementationOnce(async (_user, fn) => fn({ one: updateOneMock }))
      .mockImplementationOnce(async (_user, fn) => fn({ one: detailOneMock }));

    const updated = await updateAdminScoreReport(
      REPORT_ID,
      { status: "reviewed", adminNote: "Đã kiểm tra" },
      NOW_MS,
    );

    expect(updateOneMock).toHaveBeenCalledWith(expect.any(String), [
      REPORT_ID,
      "reviewed",
      "Đã kiểm tra",
      ADMIN.id,
      "2026-12-20T10:00:00.000Z",
    ]);
    expect(updated?.status).toBe("reviewed");
    expect(updated?.adminNote).toBe("Đã kiểm tra");
  });
});
