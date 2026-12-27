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
    const speechSql = String(mock.query.mock.calls[2][0]);
    expect(speechSql).toContain("l.status = 'published'");
    expect(speechSql).toContain("sa.mode = 'repeat'");
    expect(speechSql).toContain("distinct on (sa.lesson_id, sa.segment_id)");
    expect(speechSql).toContain("order by sa.lesson_id, sa.segment_id, sa.created_at desc");
    expect(speechSql).toContain("order by overall asc, created_at desc, segment_id asc");
    expect(speechSql).toContain("limit 5");
    expect(speechSql).not.toContain("limit 100");
    expect(speechSql.indexOf("limit 5")).toBeLessThan(
      speechSql.indexOf("public.lesson_content"),
    );
    expect(mock.one.mock.calls[2][1]).toEqual([user.id, "2026-12-27"]);

    expect(res.data.recommendation.primary?.lesson.slug).toBe("client-b1");
    expect(res.data.recommendation.alternatives.map((a) => a.lesson.slug)).toEqual([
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

  it("lọc đúng mode = 'repeat', vượt 100 lượt chấm vẫn ra đúng 5 câu thấp nhất và chỉ join payload sau limit 5", async () => {
    const now = new Date("2026-12-27T14:00:00.000Z");
    const payload = makePayload([
      { id: "s-early-low", text: "Early week tough sentence.", vi: "Câu khó đầu tuần." },
      { id: "s-shadow-clash", text: "Shadow clash sentence.", vi: "Câu trùng đoạn shadow." },
      ...Array.from({ length: 120 }, (_, i) => ({
        id: `s-${i}`,
        text: `Practice sentence ${i}.`,
      })),
    ]);

    const rawAttempts: Array<{
      lesson_id: string;
      lesson_slug: string;
      lesson_title: string;
      segment_id: string;
      mode: string;
      overall: number;
      created_at: string;
    }> = [
      // Câu điểm thấp nhất từ đầu tuần (cũ hơn 120 lượt chấm gần nhất)
      {
        lesson_id: "l1",
        lesson_slug: "standup-b1",
        lesson_title: "Daily Standup",
        segment_id: "s-early-low",
        mode: "repeat",
        overall: 31,
        created_at: "2026-12-21T08:00:00.000Z",
      },
      // Câu có điểm repeat cao (95) nhưng có bản ghi shadow_text điểm thấp (25) mới hơn
      {
        lesson_id: "l1",
        lesson_slug: "standup-b1",
        lesson_title: "Daily Standup",
        segment_id: "s-shadow-clash",
        mode: "repeat",
        overall: 95,
        created_at: "2026-12-25T08:00:00.000Z",
      },
      {
        lesson_id: "l1",
        lesson_slug: "standup-b1",
        lesson_title: "Daily Standup",
        segment_id: "s-shadow-clash",
        mode: "shadow_text",
        overall: 25,
        created_at: "2026-12-27T10:00:00.000Z",
      },
      // 120 lượt chấm repeat mới hơn với điểm cao hơn
      ...Array.from({ length: 120 }, (_, i) => ({
        lesson_id: "l1",
        lesson_slug: "standup-b1",
        lesson_title: "Daily Standup",
        segment_id: `s-${i}`,
        mode: "repeat",
        overall: 60 + (i % 35),
        created_at: new Date(
          Date.parse("2026-12-22T00:00:00.000Z") + i * 60_000,
        ).toISOString(),
      })),
    ];

    let payloadJoinCount = 0;

    mock.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockImplementationOnce(async (sql: string) => {
        // Giả lập đúng ngữ nghĩa SQL CTE trong truy vấn
        const filtersRepeat = sql.includes("sa.mode = 'repeat'");
        const hasDistinctOn = sql.includes("distinct on (sa.lesson_id, sa.segment_id)");
        const hasLimit100 = sql.includes("limit 100");
        const joinAfterLimit5 =
          sql.includes("limit 5") &&
          sql.indexOf("limit 5") < sql.indexOf("public.lesson_content");

        let rows = rawAttempts.filter((r) => (filtersRepeat ? r.mode === "repeat" : true));
        rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        if (hasLimit100) {
          rows = rows.slice(0, 100);
        }
        if (hasDistinctOn) {
          const seen = new Set<string>();
          rows = rows.filter((r) => {
            const key = `${r.lesson_id}:${r.segment_id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        }
        rows.sort((a, b) => {
          if (a.overall !== b.overall) return a.overall - b.overall;
          const timeDiff = Date.parse(b.created_at) - Date.parse(a.created_at);
          if (timeDiff !== 0) return timeDiff;
          return a.segment_id.localeCompare(b.segment_id);
        });
        const top = rows.slice(0, 5);
        payloadJoinCount = joinAfterLimit5 ? top.length : rawAttempts.length;
        return top.map((r) => ({ ...r, payload }));
      });

    mock.one
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce(null);

    const res = await getTodayData(user, now);
    expect(res.kind).toBe("ok");
    if (res.kind !== "ok") return;

    expect(payloadJoinCount).toBe(5);
    expect(res.data.lowestSentences).toHaveLength(5);
    expect(res.data.lowestSentences[0]).toMatchObject({
      segmentId: "s-early-low",
      score: 31,
    });
    expect(
      res.data.lowestSentences.some((item) => item.segmentId === "s-shadow-clash"),
    ).toBe(false);
  });

  it("trả kind: 'error' khi truy vấn DB gặp lỗi", async () => {
    mock.withUser.mockRejectedValue(new Error("db down"));
    const res = await getTodayData(user);
    expect(res).toEqual({ kind: "error" });
  });
});
