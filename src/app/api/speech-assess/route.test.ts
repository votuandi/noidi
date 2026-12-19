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
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  withUserMock: vi.fn(),
  getActiveSpeechConfigMock: vi.fn(),
  getUserSpeechQuotaMock: vi.fn(),
  recordSpeechUsageMock: vi.fn(),
  createServerScoringAdapterMock: vi.fn(),
  assessMock: vi.fn(),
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

import { POST } from "./route";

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
}): Request {
  const form = new FormData();
  if (opts.audio) form.set("audio", opts.audio, "rec.wav");
  if (opts.referenceText !== undefined) form.set("referenceText", opts.referenceText);
  if (opts.locale !== undefined) form.set("locale", opts.locale);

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
    validToken = signSpeechToken({ userId: "user-1", provider: "fake" }).token;

    getCurrentUserMock.mockResolvedValue({ id: "user-1", email: "learner@noidi.vn" });
    withUserMock.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh" });
    getActiveSpeechConfigMock.mockResolvedValue({ provider: "fake", dailyLimitSeconds: 30 });
    getUserSpeechQuotaMock.mockResolvedValue({
      usedSeconds: 10,
      dailyLimitSeconds: 30,
      remainingSeconds: 20,
      exceeded: false,
    });
    recordSpeechUsageMock.mockResolvedValue(undefined);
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
        userId: "user-1",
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
        userId: "user-1",
        status: "timeout",
      }),
    );
  });
});
