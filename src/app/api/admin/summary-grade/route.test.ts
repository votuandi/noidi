import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  gradeSummaryWithLlm: vi.fn(),
  getActiveSummaryLlmConfig: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("../../../../features/admin/ai-settings", () => ({
  getActiveSummaryLlmConfig: mock.getActiveSummaryLlmConfig,
}));
vi.mock("../../../../features/tests/summary", async () => {
  const actual = await vi.importActual<typeof import("../../../../features/tests/summary")>(
    "../../../../features/tests/summary",
  );
  return {
    ...actual,
    gradeSummaryWithLlm: mock.gradeSummaryWithLlm,
  };
});

import { POST } from "./route";

const VALID_ADMIN_BODY = {
  lang: "en",
  text: "The developer finished the login flow yesterday and testing takes two extra days.",
  summary: {
    prompt: "Summarize the standup update.",
    lang: "en",
    keyPoints: [
      { text: "The login flow is finished.", weight: 1 },
      { text: "Testing takes two extra days.", weight: 3 },
    ],
    sample: "The login flow is finished, and testing takes two extra days.",
  },
  transcript: "Yesterday I finished the login flow. The tests are taking two extra days.",
};

function makeRequest(
  body: unknown = VALID_ADMIN_BODY,
  origin: string | null = "http://localhost:8050",
) {
  return new Request("http://localhost:8050/api/admin/summary-grade", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.getCurrentUser.mockResolvedValue({
    id: "admin-1",
    email: "admin@noidi.test",
    isAdmin: true,
  });
  mock.getActiveSummaryLlmConfig.mockResolvedValue({
    provider: "fake",
    model: "fake",
  });
  mock.gradeSummaryWithLlm.mockResolvedValue({
    ok: true,
    score: 92,
    rubric: {
      version: 1,
      lang: "en",
      keyPoints: [
        {
          index: 0,
          text: "The login flow is finished.",
          weight: 1,
          status: "full",
          points: 15,
          maxPoints: 15,
          noteVi: "Đủ ý.",
        },
        {
          index: 1,
          text: "Testing takes two extra days.",
          weight: 3,
          status: "full",
          points: 45,
          maxPoints: 45,
          noteVi: "Đủ ý.",
        },
      ],
      keyPointsScore: 60,
      accuracyScore: 16,
      accuracyNoteVi: "Chính xác.",
      languageScore: 16,
      languageNoteVi: "Tự nhiên.",
      scaledFrom: 100,
      totalScore: 92,
    },
    feedback: {
      summaryVi: "Tóm tắt rất tốt.",
      lightEdit: "The developer finished the login flow yesterday, and testing takes two extra days.",
    },
    model: "fake:fake",
    latencyMs: 5,
    attempts: 1,
  });
});

describe("POST /api/admin/summary-grade", () => {
  it("returns 403 for non-admin user without calling LLM", async () => {
    mock.getCurrentUser.mockResolvedValueOnce({
      id: "learner-1",
      email: "learner@noidi.test",
      isAdmin: false,
    });
    const res = await POST(makeRequest());
    expect(res.status).toBe(403);
    expect(mock.gradeSummaryWithLlm).not.toHaveBeenCalled();
  });

  it("returns 401 when unauthenticated and 403 on bad origin", async () => {
    const resOrigin = await POST(makeRequest(VALID_ADMIN_BODY, "https://other.test"));
    expect(resOrigin.status).toBe(403);

    mock.getCurrentUser.mockResolvedValueOnce(null);
    const res401 = await POST(makeRequest());
    expect(res401.status).toBe(401);
  });

  it("returns 200 with rubric, feedback, sample, model for admin without DB writes", async () => {
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const data = await res.json();
    expect(data.score).toBe(92);
    expect(data.rubric.keyPointsScore).toBe(60);
    expect(data.sample).toBe(VALID_ADMIN_BODY.summary.sample);
    expect(data.model).toBe("fake:fake");
    expect(data.remainingToday).toBeUndefined();
    expect(mock.gradeSummaryWithLlm).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "fake",
        model: "fake",
      }),
    );
  });

  it("returns 400 too_short when admin submits < 10 words", async () => {
    const res = await POST(makeRequest({ ...VALID_ADMIN_BODY, text: "Short text only" }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("too_short");
    expect(mock.gradeSummaryWithLlm).not.toHaveBeenCalled();
  });
});
