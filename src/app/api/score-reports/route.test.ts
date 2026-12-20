import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SPEECH_COLOR_THRESHOLDS } from "../../../lib/scoring/thresholds";

const { getCurrentUserMock, withUserMock, getActiveSpeechThresholdsMock } =
  vi.hoisted(() => ({
    getCurrentUserMock: vi.fn(),
    withUserMock: vi.fn(),
    getActiveSpeechThresholdsMock: vi.fn(),
  }));

vi.mock("../../../lib/auth/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("../../../lib/db", () => ({
  withUser: withUserMock,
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

const ATTEMPT_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "22222222-2222-4222-8222-222222222222";
const USER = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "a@test.local" };

function makeRequest(body: unknown, origin = "http://localhost:3000"): Request {
  return new Request("http://localhost:3000/api/score-reports", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/score-reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUserMock.mockResolvedValue(USER);
    getActiveSpeechThresholdsMock.mockResolvedValue(DEFAULT_SPEECH_COLOR_THRESHOLDS);
  });

  it("returns 403 when Origin header does not match", async () => {
    const res = await POST(
      makeRequest({ attemptId: ATTEMPT_ID, reason: "other" }, "https://evil.example"),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 401 when user is not logged in", async () => {
    getCurrentUserMock.mockResolvedValue(null);
    const res = await POST(makeRequest({ attemptId: ATTEMPT_ID, reason: "other" }));
    expect(res.status).toBe(401);
  });

  it("returns 400 on invalid JSON or invalid payload", async () => {
    const badJson = await POST(makeRequest("{not-json"));
    expect(badJson.status).toBe(400);

    const badReason = await POST(
      makeRequest({ attemptId: ATTEMPT_ID, reason: "invalid_reason" }),
    );
    expect(badReason.status).toBe(400);
  });

  it("returns 404 when attempt does not belong to current user", async () => {
    withUserMock.mockImplementation(async (_user, fn) =>
      fn({
        one: vi.fn().mockResolvedValue(null),
      }),
    );

    const res = await POST(
      makeRequest({ attemptId: ATTEMPT_ID, reason: "correct_marked_wrong" }),
    );
    expect(res.status).toBe(404);
  });

  it("returns 201, extracts phonemes, and ignores spoofed admin fields", async () => {
    const oneMock = vi
      .fn()
      .mockResolvedValueOnce({
        id: ATTEMPT_ID,
        words: [
          {
            index: 0,
            word: "think",
            score: 58,
            errorType: "mispronunciation",
            startMs: 0,
            endMs: 300,
            phonemes: [
              { phoneme: "θ", score: 40 },
              { phoneme: "ŋ", score: 88 },
              { phoneme: "k", score: 65 },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({
        id: REPORT_ID,
        created_at: "2026-12-20T09:15:00.000Z",
      });

    withUserMock.mockImplementation(async (_user, fn) => fn({ one: oneMock }));

    const res = await POST(
      makeRequest({
        attemptId: ATTEMPT_ID,
        reason: "correct_marked_wrong",
        note: "  Tôi đọc rõ âm θ  ",
        status: "reviewed",
        adminNote: "hacked",
        userId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    );

    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      id: REPORT_ID,
      attemptId: ATTEMPT_ID,
      reason: "correct_marked_wrong",
      createdAt: "2026-12-20T09:15:00.000Z",
    });

    // Verify INSERT SQL and params do not include spoofed fields
    const [insertSql, insertParams] = oneMock.mock.calls[1] ?? [];
    expect(String(insertSql)).toContain(
      "insert into public.score_report (attempt_id, user_id, reason, note, phonemes)",
    );
    expect(insertParams).toEqual([
      ATTEMPT_ID,
      USER.id,
      "correct_marked_wrong",
      "Tôi đọc rõ âm θ",
      ["θ", "k"],
    ]);
  });

  it("returns 409 on duplicate report (Postgres 23505)", async () => {
    const dupError = Object.assign(new Error("duplicate key"), { code: "23505" });
    const oneMock = vi
      .fn()
      .mockResolvedValueOnce({ id: ATTEMPT_ID, words: [] })
      .mockRejectedValueOnce(dupError);
    withUserMock.mockImplementation(async (_user, fn) => fn({ one: oneMock }));

    const res = await POST(
      makeRequest({ attemptId: ATTEMPT_ID, reason: "wrong_not_caught" }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: "duplicate",
      message: "Bạn đã gửi báo cáo cho lượt chấm này rồi.",
    });
  });

  it("returns 500 on unexpected DB error", async () => {
    withUserMock.mockRejectedValue(new Error("db down"));
    const res = await POST(makeRequest({ attemptId: ATTEMPT_ID, reason: "other" }));
    expect(res.status).toBe(500);
  });
});
