import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScoringError, type AssessmentResult } from "../../../lib/scoring/types";
import { signSpeechToken } from "../../../lib/scoring/token";
import { encodeWav16kMono } from "../../../lib/scoring/wav";

const {
  getCurrentUserMock,
  withUserMock,
  getActiveSpeechConfigMock,
  getUserSpeechQuotaMock,
  recordSpeechUsageMock,
  createServerScoringAdapterMock,
  assessMock,
  putObjectMock,
  deleteObjectMock,
  matchApprovedErrorRulesForAssessmentMock,
  recordErrorRuleMatchesMock,
  getActiveSpeechThresholdsMock,
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  withUserMock: vi.fn(),
  getActiveSpeechConfigMock: vi.fn(),
  getUserSpeechQuotaMock: vi.fn(),
  recordSpeechUsageMock: vi.fn(),
  createServerScoringAdapterMock: vi.fn(),
  assessMock: vi.fn(),
  putObjectMock: vi.fn(),
  deleteObjectMock: vi.fn(),
  matchApprovedErrorRulesForAssessmentMock: vi.fn(),
  recordErrorRuleMatchesMock: vi.fn(),
  getActiveSpeechThresholdsMock: vi.fn(),
}));

vi.mock("../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("../../../lib/db", () => ({
  withUser: withUserMock,
}));

vi.mock("../../../lib/scoring", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/scoring")>(
    "../../../lib/scoring",
  );
  return {
    ...actual,
    createServerScoringAdapter: createServerScoringAdapterMock,
  };
});

vi.mock("../../../lib/scoring/quota", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/scoring/quota")>(
    "../../../lib/scoring/quota",
  );
  return {
    ...actual,
    getActiveSpeechConfig: getActiveSpeechConfigMock,
    getUserSpeechQuota: getUserSpeechQuotaMock,
    recordSpeechUsage: recordSpeechUsageMock,
  };
});

vi.mock("../../../lib/storage/objects", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/storage/objects")>(
    "../../../lib/storage/objects",
  );
  return {
    ...actual,
    putObject: putObjectMock,
    deleteObject: deleteObjectMock,
  };
});

vi.mock("../../../lib/scoring/error-rules-server", () => ({
  matchApprovedErrorRulesForAssessment: matchApprovedErrorRulesForAssessmentMock,
  recordErrorRuleMatches: recordErrorRuleMatchesMock,
}));

vi.mock("../../../lib/scoring/thresholds", async () => {
  const actual = await vi.importActual<typeof import("../../../lib/scoring/thresholds")>(
    "../../../lib/scoring/thresholds",
  );
  return {
    ...actual,
    getActiveSpeechThresholds: getActiveSpeechThresholdsMock,
  };
});

import { POST } from "./route";

const TEST_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const SAMPLE_RESULT: AssessmentResult = {
  provider: "fake",
  referenceText: "Hello world",
  locale: "en-US",
  overall: 88,
  accuracy: 90,
  fluency: 86,
  completeness: 100,
  prosody: 85,
  words: [],
  latencyMs: 150,
  audioSeconds: 2,
};

function makeWavBlob(seconds = 2): Blob {
  const wav = encodeWav16kMono(new Float32Array(16_000 * seconds), 16_000);
  return new Blob([Uint8Array.from(wav)], { type: "audio/wav" });
}

function makeRequest(opts: {
  token?: string;
  origin?: string;
  audio?: Blob;
  referenceText?: string;
  locale?: string;
  extra?: Record<string, string>;
}): Request {
  const form = new FormData();
  if (opts.audio) form.set("audio", opts.audio, "rec.wav");
  if (opts.referenceText !== undefined) form.set("referenceText", opts.referenceText);
  if (opts.locale !== undefined) form.set("locale", opts.locale);
  if (opts.extra) {
    for (const [k, v] of Object.entries(opts.extra)) {
      form.set(k, v);
    }
  }

  const headers: Record<string, string> = {
    origin: opts.origin ?? "http://localhost:3000",
  };
  if (opts.token) {
    headers.authorization = `Bearer ${opts.token}`;
  }

  return new Request("http://localhost:3000/api/speech-assess", {
    method: "POST",
    headers,
    body: form,
  });
}

describe("POST /api/speech-assess", () => {
  const originalSecret = process.env.AUTH_SECRET;
  let validToken = "";

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_SECRET = "test-secret-for-speech-assess-route";
    validToken = signSpeechToken({ userId: TEST_USER_ID, provider: "fake" }).token;

    getCurrentUserMock.mockResolvedValue({ id: TEST_USER_ID, email: "learner@noidi.vn" });
    withUserMock.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 });
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 30 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 30,
      remainingSeconds: 20,
      exceeded: false,
    });
    recordSpeechUsageMock.mockResolvedValue(undefined);
    putObjectMock.mockResolvedValue(undefined);
    deleteObjectMock.mockResolvedValue(undefined);
    matchApprovedErrorRulesForAssessmentMock.mockResolvedValue([]);
    recordErrorRuleMatchesMock.mockResolvedValue(undefined);
    getActiveSpeechThresholdsMock.mockResolvedValue({
      default: { good: 80, warn: 60 },
      A2: { good: 70, warn: 50 },
      B1: { good: 80, warn: 60 },
      B2: { good: 80, warn: 60 },
    });
    assessMock.mockResolvedValue(SAMPLE_RESULT);
    createServerScoringAdapterMock.mockReturnValue({
      provider: "fake",
      assess: assessMock,
    });
  });

  afterEach(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("chặn 403 sai Origin và 401 thiếu/hết hạn token", async () => {
    const badOrigin = await POST(
      makeRequest({ origin: "https://evil.example", token: validToken, audio: makeWavBlob(), referenceText: "Hi" }),
    );
    expect(badOrigin.status).toBe(403);

    const noToken = await POST(makeRequest({ audio: makeWavBlob(), referenceText: "Hi" }));
    expect(noToken.status).toBe(401);

    const wrongUserToken = signSpeechToken({ userId: "user-2", provider: "fake" }).token;
    const wrongUser = await POST(
      makeRequest({ token: wrongUserToken, audio: makeWavBlob(), referenceText: "Hi" }),
    );
    expect(wrongUser.status).toBe(401);
  });

  it("trả 400 khi WAV hỏng hoặc thiếu câu tham chiếu", async () => {
    const badWav = await POST(
      makeRequest({
        token: validToken,
        audio: new Blob([new Uint8Array(64)], { type: "audio/wav" }),
        referenceText: "Hello",
      }),
    );
    expect(badWav.status).toBe(400);

    const noText = await POST(
      makeRequest({ token: validToken, audio: makeWavBlob(), referenceText: "   " }),
    );
    expect(noText.status).toBe(400);
  });

  it("chặn 429 khi vượt hạn mức giây/ngày và không gọi adapter", async () => {
    getUserSpeechQuotaMock.mockResolvedValueOnce({
      usedSeconds: 29,
      dailyLimitSeconds: 30,
      remainingSeconds: 1,
      exceeded: false,
    });

    // Bản ghi 2 giây -> 29 + 2 > 30 -> chặn 429
    const res = await POST(
      makeRequest({ token: validToken, audio: makeWavBlob(2), referenceText: "Hello world" }),
    );
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data.code).toBe("quota_exceeded");
    expect(assessMock).not.toHaveBeenCalled();
  });

  it("chấm thành công, ghi usage và trả quota đã cộng dồn", async () => {
    const res = await POST(
      makeRequest({ token: validToken, audio: makeWavBlob(2), referenceText: "Hello world" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const data = await res.json();
    expect(data.result.overall).toBe(88);
    expect(data.quota).toEqual({
      usedSeconds: 12,
      dailyLimitSeconds: 30,
      remainingSeconds: 18,
      exceeded: false,
    });
    expect(recordSpeechUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: TEST_USER_ID,
        provider: "fake",
        audioSeconds: 2,
        status: "ok",
      }),
    );
  });

  it("chặn gọi song song cùng user bằng khóa in-flight (429)", async () => {
    let releaseFirst!: () => void;
    assessMock.mockImplementationOnce(
      () =>
        new Promise<AssessmentResult>((resolve) => {
          releaseFirst = () => resolve(SAMPLE_RESULT);
        }),
    );

    const p1 = POST(
      makeRequest({ token: validToken, audio: makeWavBlob(1), referenceText: "First" }),
    );
    // Chờ microtask để p1 vào tới coordinator
    await new Promise((r) => setTimeout(r, 10));

    const res2 = await POST(
      makeRequest({ token: validToken, audio: makeWavBlob(1), referenceText: "Second" }),
    );
    expect(res2.status).toBe(429);

    releaseFirst();
    const res1 = await p1;
    expect(res1.status).toBe(200);
  });

  it("ghi nhận status timeout và trả 504 khi adapter quá 8 giây", async () => {
    assessMock.mockRejectedValueOnce(
      new ScoringError("timeout", "Quá thời gian chấm phát âm", { status: 504 }),
    );

    const res = await POST(
      makeRequest({ token: validToken, audio: makeWavBlob(1), referenceText: "Hello" }),
    );
    expect(res.status).toBe(504);
    expect(recordSpeechUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: TEST_USER_ID,
        status: "timeout",
      }),
    );
  });

  it("persist=1: xác thực bài published + segmentId, lưu đúng điểm server tính, bỏ qua điểm giả từ client và không rò PII lên adapter", async () => {
    const insertCalls: Array<{ sql: string; params: unknown[] }> = [];
    const lessonPayload = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 2000,
          text: "Hello world",
          words: [{ t: "Hello", s: 0, e: 1000 }, { t: "world", s: 1000, e: 2000 }],
        },
      ],
    };

    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        query: vi.fn(async () => []),
        one: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 2 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return { content_version: 2, completed_at: null };
          }
          if (sql.includes("from public.lesson_content")) {
            return { payload: lessonPayload };
          }
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            insertCalls.push({ sql, params });
            return { id: "attempt-uuid-99", created_at: "2026-12-19T12:00:00.000Z" };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Hello world",
        extra: {
          persist: "1",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "repeat",
          chunkIndex: "0",
          chunkTotal: "2",
          overall: "100",
          accuracy: "100",
        },
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.attemptId).toBe("attempt-uuid-99");
    expect(data.result.attemptId).toBe("attempt-uuid-99");
    expect(data.result.overall).toBe(88);
    expect(putObjectMock).toHaveBeenCalledTimes(1);
    expect(data.savedRecordings.first.attemptId).toBe("attempt-uuid-99");
    expect(data.savedRecordings.first.audioUrl).toContain(`/media/recordings/${TEST_USER_ID}/`);
    expect(data.savedRecordings.first.audioUrl).toContain("&sig=");

    // Đảm bảo chỉ truyền audio + referenceText + locale + timeoutMs lên adapter (không rò lessonSlug/userId)
    expect(assessMock).toHaveBeenCalledTimes(1);
    const [, refTextArg, localeArg, optsArg] = assessMock.mock.calls[0];
    expect(refTextArg).toBe("Hello world");
    expect(localeArg).toBe("en-US");
    expect(optsArg).toEqual({ mode: "repeat", timeoutMs: 8000 });

    // Đảm bảo insert speech_attempt dùng đúng điểm từ server (88, 90, 86, 100, 85), không phải 100 giả từ client
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].params.slice(0, 4)).toEqual([
      TEST_USER_ID,
      "lesson-uuid-1",
      "s1",
      "repeat",
    ]);
    expect(insertCalls[0].params[4]).toMatch(new RegExp(`^${TEST_USER_ID}/.+\\.wav$`));
    expect(typeof insertCalls[0].params[5]).toBe("string");
    expect(insertCalls[0].params.slice(6, 11)).toEqual([88, 90, 86, 100, 85]);
    expect(JSON.parse(String(insertCalls[0].params[12]))).toMatchObject({
      provider: "fake",
      chunkIndex: 0,
      chunkTotal: 2,
    });
  });

  it("persist=1: trả 404 khi bài không tồn tại hoặc chưa published, không gọi adapter", async () => {
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = {
        one: vi.fn(async () => null),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(1),
        referenceText: "Hello",
        extra: {
          persist: "1",
          lessonSlug: "draft-lesson",
          segmentId: "s1",
          mode: "repeat",
        },
      }),
    );

    expect(res.status).toBe(404);
    expect(assessMock).not.toHaveBeenCalled();
    expect(recordSpeechUsageMock).not.toHaveBeenCalled();
  });

  it("persist=1: trả 400 khi segmentId không thuộc bài, không gọi adapter", async () => {
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return null;
          }
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    startMs: 0,
                    endMs: 1000,
                    text: "Hello",
                    words: [{ t: "Hello", s: 0, e: 1000 }],
                  },
                ],
              },
            };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(1),
        referenceText: "Hello",
        extra: {
          persist: "1",
          lessonSlug: "daily-standup",
          segmentId: "s99",
          mode: "repeat",
        },
      }),
    );

    expect(res.status).toBe(400);
    expect(assessMock).not.toHaveBeenCalled();
    expect(recordSpeechUsageMock).not.toHaveBeenCalled();
  });

  it("persist=0 (preview admin): chấm thật nhưng không chèn speech_attempt", async () => {
    const insertCalls: string[] = [];
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("insert into public.speech_attempt")) {
            insertCalls.push(sql);
          }
          return { timezone: "Asia/Ho_Chi_Minh" };
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(1),
        referenceText: "Hello",
        extra: { persist: "0" },
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.attemptId).toBeUndefined();
    expect(data.savedRecordings).toBeUndefined();
    expect(insertCalls).toHaveLength(0);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it("persist=1 với recording_retention_days=0: không gọi putObject và lưu audio_path=null", async () => {
    const insertCalls: Array<{ params: unknown[] }> = [];
    const lessonPayload = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 2000,
          text: "Hello world",
          words: [{ t: "Hello", s: 0, e: 1000 }, { t: "world", s: 1000, e: 2000 }],
        },
      ],
    };

    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        query: vi.fn(async () => []),
        one: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) return null;
          if (sql.includes("from public.lesson_content")) return { payload: lessonPayload };
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 0 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            insertCalls.push({ params });
            return { id: "attempt-no-audio", created_at: "2026-12-19T12:00:00.000Z" };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(1),
        referenceText: "Hello world",
        extra: {
          persist: "1",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "repeat",
        },
      }),
    );

    expect(res.status).toBe(200);
    expect(putObjectMock).not.toHaveBeenCalled();
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].params[4]).toBeNull();
    expect(insertCalls[0].params[5]).toBeNull();
  });

  it("persist=1 vượt best cũ: cắt tỉa bản best cũ và vẫn trả 200 khi deleteObject lỗi", async () => {
    const updateCalls: Array<{ params: unknown[] }> = [];
    const lessonPayload = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 2000,
          text: "Hello world",
          words: [{ t: "Hello", s: 0, e: 1000 }, { t: "world", s: 1000, e: 2000 }],
        },
      ],
    };

    deleteObjectMock.mockRejectedValueOnce(new Error("storage unavailable"));

    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        query: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes("from public.speech_attempt")) {
            return [
              {
                id: "attempt-first",
                segment_id: "s1",
                overall: 60,
                audio_path: `${TEST_USER_ID}/first.wav`,
                audio_expires_at: "2027-01-18T12:00:00.000Z",
                words: [],
                raw: {},
                created_at: "2026-12-19T08:00:00.000Z",
              },
              {
                id: "attempt-old-best",
                segment_id: "s1",
                overall: 78,
                audio_path: `${TEST_USER_ID}/old-best.wav`,
                audio_expires_at: "2027-01-18T12:00:00.000Z",
                words: [],
                raw: {},
                created_at: "2026-12-19T09:00:00.000Z",
              },
            ];
          }
          if (sql.includes("update public.speech_attempt")) {
            updateCalls.push({ params });
            return [];
          }
          return [];
        }),
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) return null;
          if (sql.includes("from public.lesson_content")) return { payload: lessonPayload };
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            return { id: "attempt-new-best", created_at: "2026-12-19T12:00:00.000Z" };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(1),
        referenceText: "Hello world",
        extra: {
          persist: "1",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "repeat",
        },
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(putObjectMock).toHaveBeenCalledTimes(1);
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].params).toEqual(["attempt-old-best", TEST_USER_ID]);
    expect(deleteObjectMock).toHaveBeenCalledWith("recordings", `${TEST_USER_ID}/old-best.wav`);
    expect(data.savedRecordings.first.attemptId).toBe("attempt-first");
    expect(data.savedRecordings.best.attemptId).toBe("attempt-new-best");
  });

  it("persist=1: nếu insert speech_attempt lỗi DB thì trả 500 và chỉ ghi speech_usage_log 1 lần với status='ok'", async () => {
    const lessonPayload = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 2000,
          text: "Hello world",
          words: [{ t: "Hello", s: 0, e: 1000 }, { t: "world", s: 1000, e: 2000 }],
        },
      ],
    };

    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        query: vi.fn(async () => []),
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return null;
          }
          if (sql.includes("from public.lesson_content")) {
            return { payload: lessonPayload };
          }
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            throw new Error("DB connection lost");
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Hello world",
        extra: {
          persist: "1",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "repeat",
        },
      }),
    );

    expect(res.status).toBe(500);
    expect(recordSpeechUsageMock).toHaveBeenCalledTimes(1);
    expect(recordSpeechUsageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: TEST_USER_ID,
        status: "ok",
      }),
    );
  });

  it("purpose=sentence (mặc định): trả matchedErrorRules và ghi vn_error_rule_match_log", async () => {
    const matchedRule = {
      ruleId: "11111111-1111-1111-1111-111111111111",
      slug: "missing-final-s",
      titleVi: "Thiếu âm cuối /s/",
      explainVi: "Tiếng Việt không có âm gió /s/ ở cuối từ.",
      tipVi: "Khép nhẹ hai hàm răng và đẩy hơi qua khe răng.",
      minimalPairs: [],
      drills: [],
      evidence: [{ wordIndex: 1, word: "works", phoneme: "s", score: 18, position: "final" }],
      lowestScore: 18,
    };
    matchApprovedErrorRulesForAssessmentMock.mockResolvedValueOnce([matchedRule]);

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "He works on Tuesday",
        extra: { level: "A2" },
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.result.matchedErrorRules).toEqual([matchedRule]);
    expect(matchApprovedErrorRulesForAssessmentMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: TEST_USER_ID }),
      SAMPLE_RESULT,
      { threshold: { good: 70, warn: 50 }, limit: 2 },
    );
    expect(recordErrorRuleMatchesMock).toHaveBeenCalledWith([
      "11111111-1111-1111-1111-111111111111",
    ]);
  });

  it("purpose=drill: không khớp luật, không ghi match log, nhưng vẫn kiểm quota 429", async () => {
    const okRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "He works on Monday.",
        extra: { purpose: "drill", level: "B1" },
      }),
    );

    expect(okRes.status).toBe(200);
    const okData = await okRes.json();
    expect(okData.result.matchedErrorRules).toEqual([]);
    expect(matchApprovedErrorRulesForAssessmentMock).not.toHaveBeenCalled();
    expect(recordErrorRuleMatchesMock).not.toHaveBeenCalled();

    // Khi hết quota, purpose=drill vẫn phải bị chặn 429
    getUserSpeechQuotaMock.mockResolvedValueOnce({
      usedSeconds: 30,
      dailyLimitSeconds: 30,
      remainingSeconds: 0,
      exceeded: true,
    });
    const blockedRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "He works on Monday.",
        extra: { purpose: "drill" },
      }),
    );
    expect(blockedRes.status).toBe(429);
  });

  it("không khớp luật nào trả matchedErrorRules: [] và không gọi recordErrorRuleMatches", async () => {
    matchApprovedErrorRulesForAssessmentMock.mockResolvedValueOnce([]);

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Hello world",
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.result.matchedErrorRules).toEqual([]);
    expect(recordErrorRuleMatchesMock).not.toHaveBeenCalled();
  });

  it("trả 400 nếu purpose hoặc level không hợp lệ", async () => {
    const badPurpose = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Hello world",
        extra: { purpose: "cheat" },
      }),
    );
    expect(badPurpose.status).toBe(400);

    const badLevel = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Hello world",
        extra: { level: "C2" },
      }),
    );
    expect(badLevel.status).toBe(400);
  });

  it("mode=shadow_text: chấp nhận WAV 38s, timeout 15s, lưu speech_attempt với audio_path=null và không tải lên kho recordings", async () => {
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 600 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 600,
      remainingSeconds: 590,
      exceeded: false,
    });

    const insertCalls: Array<{ params: unknown[] }> = [];
    const lessonPayload = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 12_000,
          text: "First sentence",
          words: [{ t: "First", s: 0, e: 5000 }, { t: "sentence", s: 5000, e: 12_000 }],
        },
        {
          id: "s2",
          speaker: "A",
          startMs: 12_000,
          endMs: 25_000,
          text: "Second sentence",
          words: [{ t: "Second", s: 12_000, e: 18_000 }, { t: "sentence", s: 18_000, e: 25_000 }],
        },
      ],
    };

    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        query: vi.fn(async () => []),
        one: vi.fn(async (sql: string, params: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-shadow", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) return null;
          if (sql.includes("from public.lesson_content")) return { payload: lessonPayload };
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            insertCalls.push({ params });
            return { id: "attempt-shadow-1" };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(38),
        referenceText: "First sentence Second sentence",
        extra: {
          persist: "1",
          mode: "shadow_text",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageIndex: "0",
          passageSegmentIds: JSON.stringify(["s1", "s2"]),
          speed: "0.75",
        },
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.attemptId).toBe("attempt-shadow-1");
    expect(putObjectMock).not.toHaveBeenCalled();

    const [, , , optsArg] = assessMock.mock.calls[0];
    expect(optsArg).toEqual({ mode: "shadow_text", timeoutMs: 15_000 });

    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0].params.slice(0, 6)).toEqual([
      TEST_USER_ID,
      "lesson-uuid-shadow",
      "s1",
      "shadow_text",
      null,
      null,
    ]);
    expect(JSON.parse(String(insertCalls[0].params[12]))).toMatchObject({
      passageIndex: 0,
      passageSegmentIds: ["s1", "s2"],
      speed: 0.75,
    });
  });

  it("mode=shadow_text: từ chối bài draft (404), passageSegmentIds sai/trùng (400), và WAV > 45s (400)", async () => {
    // Bài draft -> 404
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = { one: vi.fn(async () => null) };
      return fn(db);
    });
    const draftRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(5),
        referenceText: "Hello",
        extra: {
          persist: "1",
          mode: "shadow_text",
          lessonSlug: "draft-lesson",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1"]),
        },
      }),
    );
    expect(draftRes.status).toBe(404);

    // Trùng segment -> 400
    const dupRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(5),
        referenceText: "Hello",
        extra: {
          persist: "1",
          mode: "shadow_text",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1", "s1"]),
        },
      }),
    );
    expect(dupRes.status).toBe(400);

    // Segment không thuộc bài -> 400
    withUserMock.mockImplementationOnce(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-uuid-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) return null;
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    startMs: 0,
                    endMs: 2000,
                    text: "Hello",
                    words: [{ t: "Hello", s: 0, e: 2000 }],
                  },
                ],
              },
            };
          }
          return null;
        }),
      };
      return fn(db);
    });
    const missingSegRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(5),
        referenceText: "Hello",
        extra: {
          persist: "1",
          mode: "shadow_text",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1", "s99"]),
        },
      }),
    );
    expect(missingSegRes.status).toBe(400);

    // WAV > 45s -> 400
    const tooLongRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(46),
        referenceText: "Hello",
        extra: {
          persist: "0",
          mode: "shadow_text",
        },
      }),
    );
    expect(tooLongRes.status).toBe(400);
    expect(assessMock).not.toHaveBeenCalled();
  });

  it("mode=shadow_text với persist=0 (preview admin): cho phép text > 500 ký tự và không ghi speech_attempt", async () => {
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 600 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 600,
      remainingSeconds: 590,
      exceeded: false,
    });

    const insertCalls: string[] = [];
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("insert into public.speech_attempt")) {
            insertCalls.push(sql);
          }
          return { timezone: "Asia/Ho_Chi_Minh" };
        }),
      };
      return fn(db);
    });

    const longText = "Hello world ".repeat(60).trim(); // > 500 chars, <= 1200 chars
    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(35),
        referenceText: longText,
        extra: { persist: "0", mode: "shadow_text" },
      }),
    );
    expect(res.status).toBe(200);
    expect(insertCalls).toHaveLength(0);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it("mode=shadow_blind: trả 403 locked trước khi gọi máy chấm khi chưa đạt shadow_text >= 75 và shadow_blind_require_pass=true", async () => {
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return null;
          }
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    text: "Hello",
                    startMs: 0,
                    endMs: 2000,
                    words: [{ t: "Hello", s: 0, e: 2000 }],
                  },
                  {
                    id: "s2",
                    speaker: "B",
                    text: "World",
                    startMs: 2000,
                    endMs: 4000,
                    words: [{ t: "World", s: 2000, e: 4000 }],
                  },
                ],
              },
            };
          }
          if (sql.includes("from public.profile")) {
            return {
              timezone: "Asia/Ho_Chi_Minh",
              recording_retention_days: 30,
              shadow_blind_require_pass: true,
            };
          }
          if (sql.includes("mode = 'shadow_text'")) {
            return { passed: false };
          }
          return null;
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(10),
        referenceText: "Hello World",
        extra: {
          persist: "1",
          mode: "shadow_blind",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1", "s2"]),
          passageIndex: "0",
          speed: "0.75",
          peekCount: "2",
        },
      }),
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("locked");
    expect(assessMock).not.toHaveBeenCalled();
  });

  it("mode=shadow_blind: validate peekCount trả 400 nếu âm, không nguyên hoặc > 100", async () => {
    for (const bad of ["-1", "1.5", "101", "abc"]) {
      const res = await POST(
        makeRequest({
          token: validToken,
          audio: makeWavBlob(5),
          referenceText: "Hello",
          extra: {
            persist: "0",
            mode: "shadow_blind",
            peekCount: bad,
          },
        }),
      );
      expect(res.status).toBe(400);
    }
    expect(assessMock).not.toHaveBeenCalled();
  });

  it("mode=shadow_blind: cho qua khi shadow_blind_require_pass=false và lưu raw.peekCount không lưu audio", async () => {
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 600 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 600,
      remainingSeconds: 590,
      exceeded: false,
    });

    let insertedParams: unknown[] | null = null;
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string, params?: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return null;
          }
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    text: "Hello",
                    startMs: 0,
                    endMs: 2000,
                    words: [{ t: "Hello", s: 0, e: 2000 }],
                  },
                  {
                    id: "s2",
                    speaker: "B",
                    text: "World",
                    startMs: 2000,
                    endMs: 4000,
                    words: [{ t: "World", s: 2000, e: 4000 }],
                  },
                ],
              },
            };
          }
          if (sql.includes("from public.profile")) {
            return {
              timezone: "Asia/Ho_Chi_Minh",
              recording_retention_days: 30,
              shadow_blind_require_pass: false,
            };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            insertedParams = params ?? null;
            return { id: "attempt-blind-1" };
          }
          return null;
        }),
        query: vi.fn().mockResolvedValue([]),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(12),
        referenceText: "Hello World",
        extra: {
          persist: "1",
          mode: "shadow_blind",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1", "s2"]),
          passageIndex: "0",
          speed: "0.9",
          peekCount: "3",
        },
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.attemptId).toBe("attempt-blind-1");
    expect(putObjectMock).not.toHaveBeenCalled();
    expect(insertedParams).not.toBeNull();
    expect(insertedParams![3]).toBe("shadow_blind");
    expect(insertedParams![4]).toBeNull();
    const rawJson = JSON.parse(String(insertedParams![12]));
    expect(rawJson.peekCount).toBe(3);
  });

  it("mode=shadow_passage: chấp nhận WAV 90s, từ chối > 180s, lưu 1 bản ghi và trả shadowFullComparison", async () => {
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 600 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 600,
      remainingSeconds: 590,
      exceeded: false,
    });
    assessMock.mockResolvedValueOnce({
      provider: "fake",
      referenceText: "Hello World",
      locale: "en-US",
      overall: 88,
      accuracy: 89,
      fluency: 87,
      completeness: 90,
      prosody: 85,
      words: [],
      latencyMs: 250,
      audioSeconds: 90,
    });

    let insertCount = 0;
    let insertedMode = "";
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string, params?: unknown[]) => {
          if (sql.includes("from public.lesson where slug")) {
            return { id: "lesson-1", published: 1 };
          }
          if (sql.includes("from public.lesson_progress")) {
            return null;
          }
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    text: "Hello",
                    startMs: 0,
                    endMs: 45000,
                    words: [{ t: "Hello", s: 0, e: 45000 }],
                  },
                  {
                    id: "s2",
                    speaker: "B",
                    text: "World",
                    startMs: 45000,
                    endMs: 90000,
                    words: [{ t: "World", s: 45000, e: 90000 }],
                  },
                ],
              },
            };
          }
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 30 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            insertCount += 1;
            insertedMode = String(params?.[3] ?? "");
            return { id: "attempt-full-3" };
          }
          return null;
        }),
        query: vi.fn(async (sql: string) => {
          if (sql.includes("mode = 'shadow_passage'")) {
            return [{ overall: 72 }, { overall: 82 }];
          }
          return [];
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(90),
        referenceText: "Hello World",
        extra: {
          persist: "1",
          mode: "shadow_passage",
          lessonSlug: "daily-standup",
          segmentId: "s1",
          passageSegmentIds: JSON.stringify(["s1", "s2"]),
          speed: "1",
        },
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(insertCount).toBe(1);
    expect(insertedMode).toBe("shadow_passage");
    expect(putObjectMock).not.toHaveBeenCalled();
    expect(body.shadowFullComparison).toEqual({
      firstScore: 72,
      bestScore: 88,
      previousBestScore: 82,
      attemptCount: 3,
      deltaFromFirst: 16,
      deltaFromBest: 6,
      isNewBest: true,
    });
    expect(body.result.shadowFullComparison).toEqual(body.shadowFullComparison);

    // WAV > 180s -> 400
    const tooLongRes = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(181),
        referenceText: "Hello World",
        extra: { persist: "0", mode: "shadow_passage" },
      }),
    );
    expect(tooLongRes.status).toBe(400);
  });

  it("persist=1: cập nhật phoneme_stat và daily_activity ngay trong transaction", async () => {
    assessMock.mockResolvedValueOnce({
      ...SAMPLE_RESULT,
      words: [
        {
          index: 0,
          word: "thanks",
          score: 72,
          errorType: "none",
          startMs: 0,
          endMs: 400,
          phonemes: [
            { phoneme: "th", score: 62 },
            { phoneme: "s", score: 78 },
          ],
        },
      ],
    });

    const executedQueries: Array<{ sql: string; params: unknown[] }> = [];
    withUserMock.mockImplementation(async (_user, fn) => {
      const db = {
        one: vi.fn(async (sql: string) => {
          if (sql.includes("from public.lesson where slug")) return { id: "lesson-1", published: 1 };
          if (sql.includes("from public.lesson_progress")) return null;
          if (sql.includes("from public.lesson_content")) {
            return {
              payload: {
                speakers: [{ id: "A", name: "Alex" }],
                segments: [
                  {
                    id: "s1",
                    speaker: "A",
                    text: "Thanks",
                    startMs: 0,
                    endMs: 1000,
                    words: [{ t: "Thanks", s: 0, e: 1000 }],
                  },
                ],
              },
            };
          }
          if (sql.includes("from public.profile")) {
            return { timezone: "Asia/Ho_Chi_Minh", recording_retention_days: 0 };
          }
          if (sql.includes("insert into public.speech_attempt")) {
            return { id: "attempt-stat-1", created_at: "2026-12-26T05:00:00.000Z" };
          }
          return null;
        }),
        query: vi.fn(async (sql: string, params: unknown[] = []) => {
          executedQueries.push({ sql, params });
          return [];
        }),
      };
      return fn(db);
    });

    const res = await POST(
      makeRequest({
        token: validToken,
        audio: makeWavBlob(2),
        referenceText: "Thanks",
        extra: {
          persist: "1",
          mode: "repeat",
          lessonSlug: "daily-standup",
          segmentId: "s1",
        },
      }),
    );

    expect(res.status).toBe(200);
    const phonemeInsert = executedQueries.find((q) =>
      q.sql.includes("insert into public.phoneme_stat"),
    );
    expect(phonemeInsert).toBeDefined();
    expect(phonemeInsert?.params[1]).toEqual(["s", "θ"]);
    const activityInsert = executedQueries.find((q) =>
      q.sql.includes("insert into public.daily_activity"),
    );
    expect(activityInsert).toBeDefined();
  });
});
