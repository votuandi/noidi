import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../../../lib/db";
import type { PlacementClipServer } from "../../../features/placement/data";

const mock = vi.hoisted(() => ({
  resolveAppOrigin: vi.fn(),
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  loadPublishedPlacementClips: vi.fn(),
  recommendFirstLesson: vi.fn(),
  getActiveSpeechConfig: vi.fn(),
  getUserSpeechQuota: vi.fn(),
  recordSpeechUsage: vi.fn(),
  createServerScoringAdapter: vi.fn(),
  parseWavInfo: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../../lib/auth/origin", () => ({
  resolveAppOrigin: mock.resolveAppOrigin,
}));
vi.mock("../../../lib/auth/session", () => ({
  getCurrentUser: mock.getCurrentUser,
}));
vi.mock("../../../lib/db", () => ({
  withUser: mock.withUser,
}));
vi.mock("../../../features/placement/data", async () => {
  const actual = await vi.importActual<typeof import("../../../features/placement/data")>(
    "../../../features/placement/data",
  );
  return {
    ...actual,
    loadPublishedPlacementClips: mock.loadPublishedPlacementClips,
    recommendFirstLesson: mock.recommendFirstLesson,
  };
});
vi.mock("../../../lib/scoring/quota", () => ({
  DEFAULT_TIMEZONE: "Asia/Ho_Chi_Minh",
  getActiveSpeechConfig: mock.getActiveSpeechConfig,
  getLocalDateString: () => "2026-12-26",
  getUserSpeechQuota: mock.getUserSpeechQuota,
  recordSpeechUsage: mock.recordSpeechUsage,
}));
vi.mock("../../../lib/scoring", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/scoring")>("../../../lib/scoring");
  return {
    ...actual,
    createServerScoringAdapter: mock.createServerScoringAdapter,
  };
});
vi.mock("../../../lib/scoring/wav", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/scoring/wav")>(
    "../../../lib/scoring/wav",
  );
  return {
    ...actual,
    parseWavInfo: mock.parseWavInfo,
  };
});

import { POST as startPost } from "./start/route";
import { POST as answerPost } from "./answer/route";
import { POST as speakPost } from "./speak/route";
import { POST as completePost } from "./complete/route";
import { POST as feedbackPost } from "./feedback/route";

const ORIGIN = "http://localhost:3000";
const ATTEMPT_ID = "55555555-5555-4555-8555-555555555555";
const learner = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "a@test.local", isAdmin: false };

const sampleClips: PlacementClipServer[] = [
  {
    id: "clip-1",
    band: "A2",
    lessonId: "11111111-1111-4111-8111-111111111111",
    lessonSlug: "lesson-a2",
    audioUrl: "/media/lessons/lesson-a2/v1/audio.m4a",
    segmentId: "s1",
    startMs: 0,
    endMs: 3000,
    question: "Người nói cần gửi gì?",
    options: ["Báo cáo", "Hóa đơn"],
    answerIndex: 0,
    segment: {
      id: "s1",
      text: "Please send the report today.",
      startMs: 0,
      endMs: 3000,
      words: [
        { t: "Please", s: 0, e: 500 },
        { t: "send", s: 500, e: 1000 },
        { t: "the", s: 1000, e: 1300 },
        { t: "report", s: 1300, e: 2100 },
        { t: "today", s: 2100, e: 3000 },
      ],
    },
  },
  {
    id: "clip-2",
    band: "A2+",
    lessonId: "22222222-2222-4222-8222-222222222222",
    lessonSlug: "lesson-a2p",
    audioUrl: "/media/lessons/lesson-a2p/v1/audio.m4a",
    segmentId: "s2",
    startMs: 3000,
    endMs: 6500,
    question: "Cuộc họp bắt đầu khi nào?",
    options: ["9 giờ", "10 giờ"],
    answerIndex: 1,
    segment: {
      id: "s2",
      text: "Our meeting starts at ten.",
      startMs: 3000,
      endMs: 6500,
      words: [
        { t: "Our", s: 3000, e: 3500 },
        { t: "meeting", s: 3500, e: 4300 },
        { t: "starts", s: 4300, e: 5000 },
        { t: "at", s: 5000, e: 5400 },
        { t: "ten", s: 5400, e: 6500 },
      ],
    },
  },
];

function jsonReq(path: string, body: unknown, origin: string | null = ORIGIN): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (origin !== null) headers.origin = origin;
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("placement API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.resolveAppOrigin.mockReturnValue(ORIGIN);
    mock.getCurrentUser.mockResolvedValue(learner);
    mock.loadPublishedPlacementClips.mockResolvedValue(sampleClips);
    mock.recommendFirstLesson.mockResolvedValue({
      slug: "lesson-b1",
      title: "Weekly Standup",
      topic: "meetings",
      cefr: "B1",
      durationMs: 75000,
    });
  });

  it("trả 403 khi sai Origin và 401 khi chưa đăng nhập", async () => {
    const res403 = await startPost(
      jsonReq("/api/placement/start", { goal: "meetings_work", dailyMinutes: 15 }, "https://evil.example"),
    );
    expect(res403.status).toBe(403);
    expect(res403.headers.get("cache-control")).toBe("no-store");

    mock.getCurrentUser.mockResolvedValueOnce(null);
    const res401 = await startPost(
      jsonReq("/api/placement/start", { goal: "meetings_work", dailyMinutes: 15 }),
    );
    expect(res401.status).toBe(401);
    expect(res401.headers.get("cache-control")).toBe("no-store");
  });

  it("/api/placement/start tạo attempt và ẩn hoàn toàn answerIndex và text", async () => {
    mock.withUser.mockImplementation(async (_u, fn: (db: Db) => Promise<unknown>) =>
      fn({ one: vi.fn().mockResolvedValue({ id: ATTEMPT_ID }) } as unknown as Db),
    );

    const res = await startPost(
      jsonReq("/api/placement/start", {
        goal: "meetings_work",
        dailyMinutes: 15,
        reminderEnabled: true,
        reminderTime: "20:00",
        timezone: "Asia/Ho_Chi_Minh",
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const data = await res.json();
    expect(data.attemptId).toBe(ATTEMPT_ID);
    expect(data.items).toHaveLength(2);
    expect(data.speakingPrompts).toHaveLength(3);
    expect("answerIndex" in data.items[0]).toBe(false);
    expect("text" in data.items[0]).toBe(false);
    expect("segment" in data.items[0]).toBe(false);
  });

  it("/api/placement/answer chặn nhảy cóc band và chặn nộp tiếp sau khi dừng sớm", async () => {
    // 1. Nhảy cóc từ A2 sang A2+
    mock.withUser.mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
      fn({
        one: vi.fn().mockResolvedValue({
          id: ATTEMPT_ID,
          listening_results: [],
          stopped_early: false,
          completed_at: null,
        }),
        query: vi.fn(),
      } as unknown as Db),
    );

    const skipRes = await answerPost(
      jsonReq("/api/placement/answer", {
        attemptId: ATTEMPT_ID,
        band: "A2+",
        dictation: "Our meeting starts at ten.",
        selectedIndex: 1,
      }),
    );
    expect(skipRes.status).toBe(400);

    // 2. Sai 2 đoạn liên tiếp -> stoppedEarly = true
    const updateSpy = vi.fn().mockResolvedValue([]);
    mock.withUser.mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
      fn({
        one: vi.fn().mockResolvedValue({
          id: ATTEMPT_ID,
          listening_results: [
            { band: "A2", score: 20, dictationScore: 10, questionCorrect: false, passed: false },
          ],
          stopped_early: false,
          completed_at: null,
        }),
        query: updateSpy,
      } as unknown as Db),
    );

    const secondFail = await answerPost(
      jsonReq("/api/placement/answer", {
        attemptId: ATTEMPT_ID,
        band: "A2+",
        dictation: "wrong words",
        selectedIndex: 0,
      }),
    );
    expect(secondFail.status).toBe(200);
    const secondBody = await secondFail.json();
    expect(secondBody.passed).toBe(false);
    expect(secondBody.stoppedEarly).toBe(true);
    expect(secondBody.nextBand).toBeNull();
    expect(secondBody.expectedText).toBe("Our meeting starts at ten.");

    // 3. Đã stopped_early -> từ chối nộp thêm
    mock.withUser.mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
      fn({
        one: vi.fn().mockResolvedValue({
          id: ATTEMPT_ID,
          listening_results: [],
          stopped_early: true,
          completed_at: null,
        }),
        query: vi.fn(),
      } as unknown as Db),
    );

    const afterStop = await answerPost(
      jsonReq("/api/placement/answer", {
        attemptId: ATTEMPT_ID,
        band: "A2",
        dictation: "Please send the report today.",
        selectedIndex: 0,
      }),
    );
    expect(afterStop.status).toBe(400);
  });

  it("/api/placement/speak chấm WAV, kiểm hạn mức và ghi speech_usage_log", async () => {
    mock.parseWavInfo.mockReturnValue({ audioSeconds: 3, sampleRate: 16000, channels: 1 });
    mock.getActiveSpeechConfig.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 300 });
    mock.getUserSpeechQuota.mockResolvedValue({
      usedSeconds: 10,
      limitSeconds: 300,
      remainingSeconds: 290,
      exceeded: false,
    });
    mock.createServerScoringAdapter.mockReturnValue({
      assess: vi.fn().mockResolvedValue({ overall: 82, accuracy: 85, fluency: 80 }),
    });
    mock.recordSpeechUsage.mockResolvedValue(undefined);

    mock.withUser
      .mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
        fn({
          one: vi.fn().mockResolvedValue({
            id: ATTEMPT_ID,
            timezone: "Asia/Ho_Chi_Minh",
            completed_at: null,
          }),
        } as unknown as Db),
      )
      .mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
        fn({
          one: vi.fn().mockResolvedValue({ speaking_results: [], completed_at: null }),
          query: vi.fn().mockResolvedValue([]),
        } as unknown as Db),
      );

    const fd = new FormData();
    fd.set("attemptId", ATTEMPT_ID);
    fd.set("sentenceIndex", "0");
    fd.set("audio", new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/wav" }), "rec.wav");

    const req = new Request(`${ORIGIN}/api/placement/speak`, {
      method: "POST",
      headers: { origin: ORIGIN },
      body: fd,
    });
    const res = await speakPost(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      sentenceIndex: 0,
      score: 82,
      accuracy: 85,
      fluency: 80,
      completedCount: 1,
    });
    expect(mock.recordSpeechUsage).toHaveBeenCalledTimes(1);
  });

  it("/api/placement/complete chốt profile kể cả khi bỏ qua bước nói và bỏ qua manualLevel khi có bài nghe", async () => {
    const querySpy = vi.fn().mockResolvedValue([]);
    mock.withUser
      .mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
        fn({
          one: vi.fn().mockResolvedValue({
            id: ATTEMPT_ID,
            goal: "meetings_work",
            daily_minutes: 15,
            reminder_time: "20:00",
            reminder_enabled: true,
            timezone: "Asia/Ho_Chi_Minh",
            listening_results: [
              { band: "A2", score: 85, dictationScore: 80, questionCorrect: true, passed: true },
              { band: "A2+", score: 40, dictationScore: 20, questionCorrect: false, passed: false },
            ],
            speaking_results: [],
            stopped_early: false,
          }),
        } as unknown as Db),
      )
      .mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
        fn({ query: querySpy } as unknown as Db),
      );

    const res = await completePost(
      jsonReq("/api/placement/complete", {
        attemptId: ATTEMPT_ID,
        skipSpeaking: true,
        manualLevel: "B2",
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    // Có bài nghe nên không tin manualLevel="B2"; highestBand="A2" => listenLevel="A2"
    expect(body.listenLevel).toBe("A2");
    expect(body.speakLevel).toBe("A2");
    expect(body.skippedSpeaking).toBe(true);
    expect(body.recommendedLesson?.slug).toBe("lesson-b1");
    expect(querySpy).toHaveBeenCalledTimes(2);
  });

  it("/api/placement/feedback lưu phản hồi hợp lệ và chặn giá trị sai", async () => {
    const bad = await feedbackPost(jsonReq("/api/placement/feedback", { feedback: "other" }));
    expect(bad.status).toBe(400);

    const querySpy = vi.fn().mockResolvedValue([]);
    mock.withUser.mockImplementationOnce(async (_u, fn: (db: Db) => Promise<unknown>) =>
      fn({ query: querySpy } as unknown as Db),
    );

    const ok = await feedbackPost(jsonReq("/api/placement/feedback", { feedback: "just_right" }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, feedback: "just_right" });
    expect(querySpy).toHaveBeenCalledTimes(1);
  });
});
