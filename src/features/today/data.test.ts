import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  withUser: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  withUser: mock.withUser,
}));

import { getTodayData } from "./data";

const user = { id: "user-1", email: "learner@noidi.test" };

function makePayload(segments: Array<{ id: string; text: string; vi?: string }>) {
  return {
    speakers: [{ id: "A", name: "Minh" }],
    segments: segments.map((s, idx) => ({
      id: s.id,
      speaker: "A",
      startMs: idx * 3000,
      endMs: idx * 3000 + 2500,
      text: s.text,
      ...(s.vi !== undefined ? { vi: s.vi } : {}),
      words: [{ t: "Hi", s: idx * 3000, e: idx * 3000 + 500 }],
    })),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.withUser.mockImplementation(async (_u, fn) =>
    fn({ query: mock.query, one: mock.one }),
  );
});

describe("getTodayData", () => {
  it("lọc tường minh status = 'published', lấy dữ liệu ngày theo timezone và chọn đúng 5 câu điểm thấp nhất", async () => {
    const now = new Date("2026-12-27T14:00:00.000Z");

    mock.query
      .mockResolvedValueOnce([
        {
          id: "l1",
          slug: "standup-b1",
          title: "Daily Standup",
          situation: "Báo cáo tiến độ buổi sáng",
          topic: "meetings",
          cefr: "B1",
          accent: "en-US",
          duration_ms: 120_000,
          wpm: 130,
          created_at: "2026-12-20T00:00:00.000Z",
        },
        {
          id: "l2",
          slug: "client-b1",
          title: "Client Call",
          situation: "Gọi khách hàng",
          topic: "clients",
          cefr: "B1",
          accent: "en-GB",
          duration_ms: 150_000,
          wpm: 135,
          created_at: "2026-12-21T00:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          lesson_id: "l1",
          lesson_slug: "standup-b1",
          lesson_title: "Daily Standup",
          segment_id: "s1",
          overall: 52.4,
          created_at: "2026-12-26T10:00:00.000Z",
          payload: makePayload([
            { id: "s1", text: "Could you send the update?", vi: "Bạn gửi cập nhật nhé?" },
          ]),
        },
      ]);

    mock.one
      .mockResolvedValueOnce({
        listen_level: "B1",
        speak_level: "B1",
        goal: "meetings_work",
        daily_minutes: 20,
        timezone: "Asia/Ho_Chi_Minh",
        onboarding_completed_at: "2026-12-01T00:00:00.000Z",
      })
      .mockResolvedValueOnce({ count: 7 })
      .mockResolvedValueOnce({ minutes: 12 });

    const res = await getTodayData(user, now);
    expect(res.kind).toBe("ok");
    if (res.kind !== "ok") return;

    expect(mock.query.mock.calls[0][0]).toContain("status = 'published'");
    expect(mock.query.mock.calls[2][0]).toContain("l.status = 'published'");
    expect(mock.one.mock.calls[2][1]).toEqual([user.id, "2026-12-27"]);

    expect(res.data.recommendation.primary?.lesson.slug).toBe("client-b1");
    expect(res.data.recommendation.alternatives.map((l) => l.slug)).toEqual([
      "standup-b1",
    ]);
    expect(res.data.dueVocabCount).toBe(7);
    expect(res.data.todayMinutes).toBe(12);
    expect(res.data.dailyGoalMinutes).toBe(20);
    expect(res.data.onboardingCompleted).toBe(true);
    expect(res.data.lowestSentences).toEqual([
      {
        lessonSlug: "standup-b1",
        lessonTitle: "Daily Standup",
        segmentId: "s1",
        text: "Could you send the update?",
        vi: "Bạn gửi cập nhật nhé?",
        score: 52,
        createdAt: "2026-12-26T10:00:00.000Z",
      },
    ]);
  });

  it("fallback timezone Asia/Ho_Chi_Minh và daily_minutes = 15 khi profile rỗng", async () => {
    const now = new Date("2026-12-27T18:00:00.000Z"); // 2026-12-28 01:00 ở VN

    mock.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mock.one
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce(null);

    const res = await getTodayData(user, now);
    expect(res.kind).toBe("ok");
    if (res.kind !== "ok") return;

    expect(mock.one.mock.calls[2][1]).toEqual([user.id, "2026-12-28"]);
    expect(res.data.dailyGoalMinutes).toBe(15);
    expect(res.data.todayMinutes).toBe(0);
    expect(res.data.dueVocabCount).toBe(0);
    expect(res.data.onboardingCompleted).toBe(false);
    expect(res.data.recommendation.primary).toBeNull();
  });

  it("trả kind: 'error' khi truy vấn DB gặp lỗi", async () => {
    mock.withUser.mockRejectedValue(new Error("db down"));
    const res = await getTodayData(user);
    expect(res).toEqual({ kind: "error" });
  });
});
