import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  one: vi.fn(),
  query: vi.fn(),
  gradeSummaryWithLlm: vi.fn(),
  getActiveSummaryLlmConfig: vi.fn(),
  recordSummaryGradeLog: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));
vi.mock("../../../features/admin/ai-settings", () => ({
  getActiveSummaryLlmConfig: mock.getActiveSummaryLlmConfig,
  recordSummaryGradeLog: mock.recordSummaryGradeLog,
}));
vi.mock("../../../features/tests/summary", async () => {
  const actual = await vi.importActual<typeof import("../../../features/tests/summary")>(
    "../../../features/tests/summary",
  );
  return {
    ...actual,
    gradeSummaryWithLlm: mock.gradeSummaryWithLlm,
  };
});

import { POST } from "./route";

const SAMPLE_PAYLOAD = {
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 0,
      endMs: 2000,
      text: "Yesterday I finished the login flow.",
      words: [{ t: "Yesterday", s: 0, e: 500 }],
    },
  ],
  tests: {
    summary: {
      prompt: "Summarize the standup update.",
      lang: "en",
      keyPoints: [
        { text: "The login flow is finished.", weight: 1 },
        { text: "Testing takes two extra days.", weight: 3 },
      ],
      sample: "The login flow is finished, but testing takes two extra days.",
    },
  },
};

const VALID_BODY = {
  slug: "standup-delay-b1",
  version: 1,
  lang: "en",
  text: "The developer finished the login flow yesterday, and testing will take two extra days.",
};

const FAKE_GRADED = {
  ok: true as const,
  score: 88,
  rubric: {
    version: 1 as const,
    lang: "en" as const,
    keyPoints: [
      {
        index: 0,
        text: "The login flow is finished.",
        weight: 1 as const,
        status: "full" as const,
        points: 15,
        maxPoints: 15,
        noteVi: "Đủ ý.",
      },
      {
        index: 1,
        text: "Testing takes two extra days.",
        weight: 3 as const,
        status: "full" as const,
        points: 45,
        maxPoints: 45,
        noteVi: "Đủ ý.",
      },
    ],
    keyPointsScore: 60,
    accuracyScore: 14,
    accuracyNoteVi: "Đúng trọng tâm.",
    languageScore: 14,
    languageNoteVi: "Khá tự nhiên.",
    scaledFrom: 100 as const,
    totalScore: 88,
  },
  feedback: {
    summaryVi: "Tóm tắt tốt.",
    lightEdit: "The developer finished the login flow yesterday, and testing takes two extra days.",
  },
  model: "anthropic:claude-sonnet-4-5",
  provider: "anthropic" as const,
  modelName: "claude-sonnet-4-5",
  latencyMs: 420,
  attempts: 1,
};

function makeRequest(body: unknown = VALID_BODY, origin: string | null = "http://localhost:8050") {
  return new Request("http://localhost:8050/api/summary-grade", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });
}

function setupDbForSuccess(usedToday = 9) {
  mock.one
    .mockResolvedValueOnce({ id: "lesson-1", published: 1 })
    .mockResolvedValueOnce({ content_version: 1, completed_at: null })
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
    .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" })
    .mockResolvedValueOnce({ count: usedToday })
    .mockResolvedValueOnce({ count: usedToday });
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.getCurrentUser.mockResolvedValue({
    id: "user-1",
    email: "learner@noidi.test",
    isAdmin: false,
  });
  mock.withUser.mockImplementation(
    async (_user: unknown, fn: (db: { one: typeof mock.one; query: typeof mock.query }) => unknown) =>
      fn({ one: mock.one, query: mock.query }),
  );
  mock.query.mockResolvedValue({ rows: [] });
  mock.gradeSummaryWithLlm.mockResolvedValue(FAKE_GRADED);
  mock.getActiveSummaryLlmConfig.mockResolvedValue({
    provider: "anthropic",
    model: "claude-sonnet-4-5",
  });
  mock.recordSummaryGradeLog.mockResolvedValue(undefined);
});

describe("POST /api/summary-grade", () => {
  it("rejects bad origin with 403 and unauthenticated with 401", async () => {
    const res403 = await POST(makeRequest(VALID_BODY, "https://evil.example"));
    expect(res403.status).toBe(403);
    expect(res403.headers.get("cache-control")).toBe("no-store");

    mock.getCurrentUser.mockResolvedValueOnce(null);
    const res401 = await POST(makeRequest());
    expect(res401.status).toBe(401);
  });

  it("rejects body > 8192 bytes with 413", async () => {
    const huge = JSON.stringify({ ...VALID_BODY, text: "a".repeat(9000) });
    const res = await POST(makeRequest(huge));
    expect(res.status).toBe(413);
  });

  it("rejects < 10 words with 400 too_short without calling DB or LLM", async () => {
    const res = await POST(makeRequest({ ...VALID_BODY, text: "Only five short words here" }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("too_short");
    expect(data.wordCount).toBe(5);
    expect(mock.withUser).not.toHaveBeenCalled();
    expect(mock.gradeSummaryWithLlm).not.toHaveBeenCalled();
  });

  it("grades 10th attempt, inserts summary_attempt with model, and returns sample & remainingToday=0", async () => {
    setupDbForSuccess(9);
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const data = await res.json();
    expect(data.score).toBe(88);
    expect(data.model).toBe("anthropic:claude-sonnet-4-5");
    expect(data.sample).toBe(SAMPLE_PAYLOAD.tests.summary.sample);
    expect(data.remainingToday).toBe(0);

    expect(mock.query).toHaveBeenCalledTimes(1);
    const [sql, params] = mock.query.mock.calls[0];
    expect(sql).toContain("insert into public.summary_attempt");
    expect(params[7]).toBe("anthropic:claude-sonnet-4-5");

    expect(mock.recordSummaryGradeLog).toHaveBeenCalledTimes(1);
    const logArg = mock.recordSummaryGradeLog.mock.calls[0][0];
    expect(logArg).toEqual({
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      status: "ok",
      latencyMs: 420,
      attempts: 1,
    });
    expect("text" in logArg).toBe(false);
    expect("userId" in logArg).toBe(false);
  });

  it("uses active summary model from ai_setting and stores it in summary_attempt.model", async () => {
    setupDbForSuccess(1);
    mock.getActiveSummaryLlmConfig.mockResolvedValueOnce({
      provider: "openai",
      model: "gpt-4.1-mini",
    });
    mock.gradeSummaryWithLlm.mockResolvedValueOnce({
      ...FAKE_GRADED,
      provider: "openai",
      modelName: "gpt-4.1-mini",
      model: "openai:gpt-4.1-mini",
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(mock.gradeSummaryWithLlm).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "openai",
        model: "gpt-4.1-mini",
      }),
    );
    const [, params] = mock.query.mock.calls[0];
    expect(params[7]).toBe("openai:gpt-4.1-mini");
  });

  it("blocks 11th attempt with 429 daily_limit without calling LLM", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 1 })
      .mockResolvedValueOnce({ content_version: 1, completed_at: null })
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" })
      .mockResolvedValueOnce({ count: 10 });

    const res = await POST(makeRequest());
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data.code).toBe("daily_limit");
    expect(data.remainingToday).toBe(0);
    expect(mock.gradeSummaryWithLlm).not.toHaveBeenCalled();
    expect(mock.query).not.toHaveBeenCalled();
  });

  it("returns 502 grading_failed and does not insert into DB when LLM fails", async () => {
    setupDbForSuccess(3);
    mock.gradeSummaryWithLlm.mockResolvedValueOnce({
      ok: false,
      code: "grading_failed",
      errorKind: "schema_error",
      message: "AI chưa trả về kết quả hợp lệ.",
      latencyMs: 510,
      attempts: 2,
      provider: "anthropic",
      model: "claude-sonnet-4-5",
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.code).toBe("grading_failed");
    expect(mock.query).not.toHaveBeenCalled();
    expect(mock.recordSummaryGradeLog).toHaveBeenCalledWith({
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      status: "schema_error",
      latencyMs: 510,
      attempts: 2,
    });
  });

  it("rejects concurrent request from same user with 429 in_flight", async () => {
    setupDbForSuccess(9);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mock.gradeSummaryWithLlm.mockImplementationOnce(async () => {
      await gate;
      return FAKE_GRADED;
    });

    const firstPromise = POST(makeRequest());
    await new Promise((r) => setTimeout(r, 15));
    const secondRes = await POST(makeRequest());
    expect(secondRes.status).toBe(429);
    const secondData = await secondRes.json();
    expect(secondData.code).toBe("in_flight");

    release();
    const firstRes = await firstPromise;
    expect(firstRes.status).toBe(200);
  });
});
