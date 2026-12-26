import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  one: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));

import { POST } from "./route";

const SAMPLE_PAYLOAD = {
  speakers: [
    { id: "A", name: "Alex" },
    { id: "B", name: "Mai" },
  ],
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 0,
      endMs: 2000,
      text: "Yesterday I finished the login flow.",
      vi: "Hôm qua tôi xong luồng đăng nhập.",
      words: [{ t: "Yesterday", s: 0, e: 500, ipa: "ˈjestərdeɪ" }],
    },
    {
      id: "s2",
      speaker: "B",
      startMs: 2500,
      endMs: 5000,
      text: "The tests are taking two extra days.",
      vi: "Phần kiểm thử tốn thêm hai ngày.",
      words: [{ t: "The", s: 2500, e: 2700, ipa: "ðə" }],
    },
  ],
};

function makeRequest(
  body: unknown = { slug: "standup-delay-b1", version: 1 },
  origin: string | null = "http://localhost:8050",
) {
  return new Request("http://localhost:8050/api/listening-result", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });
}

function setupLessonLookup(published = 1) {
  mock.one
    .mockResolvedValueOnce({ id: "lesson-1", published })
    .mockResolvedValueOnce({ content_version: 1, completed_at: null })
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.getCurrentUser.mockResolvedValue({ id: "user-1", email: "learner@test.local" });
  mock.withUser.mockImplementation(
    async (
      _user: unknown,
      fn: (db: { one: typeof mock.one; query: typeof mock.query }) => Promise<Response>,
    ) => fn({ one: mock.one, query: mock.query }),
  );
});

describe("POST /api/listening-result", () => {
  it("trả 403 khi sai hoặc thiếu Origin", async () => {
    const res = await POST(makeRequest(undefined, "https://evil.example"));
    expect(res.status).toBe(403);
    expect(mock.getCurrentUser).not.toHaveBeenCalled();
  });

  it("trả 401 khi chưa đăng nhập", async () => {
    mock.getCurrentUser.mockResolvedValueOnce(null);
    const res = await POST(makeRequest());
    expect(res.status).toBe(401);
  });

  it("trả 400 khi client gửi thêm trường score giả", async () => {
    const res = await POST(makeRequest({ slug: "standup-delay-b1", version: 1, score: 100 }));
    expect(res.status).toBe(400);
    expect(mock.withUser).not.toHaveBeenCalled();
  });

  it("trả 404 khi slug sai định dạng hoặc bài draft/không tồn tại", async () => {
    const badSlug = await POST(makeRequest({ slug: "BAD SLUG", version: 1 }));
    expect(badSlug.status).toBe(404);

    mock.one.mockResolvedValueOnce(null);
    const missing = await POST(makeRequest({ slug: "draft-lesson", version: 1 }));
    expect(missing.status).toBe(404);
  });

  it("trả 400 no_attempts khi chưa làm phần nào và chưa có kết quả trước đó", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([]); // existing listening_test_result
    mock.query.mockResolvedValueOnce([]); // test_attempt
    mock.one.mockResolvedValueOnce(null); // summary_attempt

    const res = await POST(makeRequest());
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("no_attempts");
  });

  it("tính đúng trọng số 4 phần, lưu DB và trả kết quả kèm so sánh & câu nghe sót", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([]); // existing listening_test_result
    mock.query.mockResolvedValueOnce([
      {
        type: "mcq",
        score: "80.00",
        created_at: "2026-12-19T01:00:00.000Z",
        answers: {
          version: 1,
          practiceMode: false,
          items: [{ id: "q1", selected: 1, correct: false, segmentId: "s1" }],
        },
      },
      {
        type: "gap",
        score: "60.00",
        created_at: "2026-12-19T01:01:00.000Z",
        answers: {
          version: 1,
          byGroup: {},
          items: [
            { id: "g1", segmentId: "s2", kind: "final-ed", group: "final-sound", input: "finish", status: "wrong" },
          ],
        },
      },
      {
        type: "dictation",
        score: "100.00",
        created_at: "2026-12-19T01:02:00.000Z",
        answers: { version: 1, byKind: {}, items: [] },
      },
    ]);
    mock.one.mockResolvedValueOnce({ score: "50.00", created_at: "2026-12-19T01:03:00.000Z" }); // summary_attempt

    // INSERT returning — verify server-computed SQL params
    mock.one.mockImplementationOnce(async (_sql: string, params: unknown[]) => {
      expect(params[4]).toBe(80);
      expect(params[5]).toBe(60);
      expect(params[6]).toBe(100);
      expect(params[7]).toBe(50);
      expect(params[8]).toBe(75);
      return {
        id: "res-1",
        attempt_no: 1,
        mcq_score: params[4],
        gap_score: params[5],
        dictation_score: params[6],
        summary_score: params[7],
        overall_score: params[8],
        error_stats: JSON.parse(String(params[9])),
        missed_segment_ids: params[10],
        missed_details: JSON.parse(String(params[11])),
        created_at: "2026-12-19T01:05:00.000Z",
      };
    });

    // recordListeningCompletion: lesson_progress, profile timezone, daily_activity
    mock.query.mockResolvedValueOnce([]);
    mock.one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" });
    mock.query.mockResolvedValueOnce([]);

    // Recent 5 lessons
    mock.query.mockResolvedValueOnce([
      { error_stats: { "final-sound": 3, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 } },
    ]);

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const data = await res.json();
    expect(data.latest.overallScore).toBe(75);
    expect(data.totalAttempts).toBe(1);
    expect(data.first.attemptNo).toBe(1);
    expect(data.best.attemptNo).toBe(1);
    expect(data.recentLessonCount).toBe(1);
    expect(data.missedSentences.map((m: { segmentId: string }) => m.segmentId)).toEqual(["s2", "s1"]);
    expect(data.missedSentences[0].text).toBe("The tests are taking two extra days.");
  });

  it("bỏ qua phần chưa làm và chuẩn hóa trọng số trên server", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([]); // existing
    mock.query.mockResolvedValueOnce([
      { type: "mcq", score: 80, created_at: "2026-12-19T01:00:00.000Z", answers: { version: 1, practiceMode: false, items: [] } },
      { type: "dictation", score: 100, created_at: "2026-12-19T01:01:00.000Z", answers: { version: 1, byKind: {}, items: [] } },
    ]);
    mock.one.mockResolvedValueOnce(null); // no summary

    mock.one.mockImplementationOnce(async (_sql: string, params: unknown[]) => ({
      id: "res-2",
      attempt_no: 1,
      mcq_score: params[4],
      gap_score: params[5],
      dictation_score: params[6],
      summary_score: params[7],
      overall_score: params[8],
      error_stats: JSON.parse(String(params[9])),
      missed_segment_ids: params[10],
      missed_details: JSON.parse(String(params[11])),
      created_at: "2026-12-19T01:05:00.000Z",
    }));
    mock.query.mockResolvedValueOnce([]); // lesson_progress completed_at
    mock.one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" }); // profile timezone
    mock.query.mockResolvedValueOnce([]); // daily_activity
    mock.query.mockResolvedValueOnce([]); // recent

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.latest.overallScore).toBe(90.91);
    expect(data.latest.scores).toEqual({ mcq: 80, gap: null, dictation: 100, summary: null });
  });

  it("idempotent khi gọi lại mà không có lượt nộp mới (không insert thêm)", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([
      {
        id: "res-1",
        attempt_no: 1,
        mcq_score: "70.00",
        gap_score: null,
        dictation_score: null,
        summary_score: null,
        overall_score: "70.00",
        error_stats: { "final-sound": 0, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 },
        missed_segment_ids: [],
        missed_details: [],
        created_at: "2026-12-19T01:05:00.000Z",
      },
    ]);
    mock.query.mockResolvedValueOnce([]); // không có test_attempt mới sau cutoff
    mock.one.mockResolvedValueOnce(null); // không có summary_attempt mới sau cutoff
    mock.query.mockResolvedValueOnce([]); // recent lessons

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalAttempts).toBe(1);
    expect(data.latest.overallScore).toBe(70);
    // 3 lần one (lesson, progress, content) + 1 lần summary = 4; không có lần thứ 5 (insert)
    expect(mock.one).toHaveBeenCalledTimes(4);
  });

  it("giữ đúng lần đầu (first) và lần cao nhất (best) khi làm lại lần 2", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([
      {
        id: "res-1",
        attempt_no: 1,
        mcq_score: "60.00",
        gap_score: null,
        dictation_score: null,
        summary_score: null,
        overall_score: "60.00",
        error_stats: { "final-sound": 2, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 },
        missed_segment_ids: ["s1"],
        missed_details: [{ segmentId: "s1", sources: ["mcq"], errorCount: 1, groups: [] }],
        created_at: "2026-12-19T01:05:00.000Z",
      },
    ]);
    mock.query.mockResolvedValueOnce([
      { type: "mcq", score: 90, created_at: "2026-12-19T02:00:00.000Z", answers: { version: 1, practiceMode: false, items: [] } },
    ]);
    mock.one.mockResolvedValueOnce(null); // no summary
    mock.one.mockResolvedValueOnce({
      id: "res-2",
      attempt_no: 2,
      mcq_score: "90.00",
      gap_score: null,
      dictation_score: null,
      summary_score: null,
      overall_score: "90.00",
      error_stats: { "final-sound": 0, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 },
      missed_segment_ids: [],
      missed_details: [],
      created_at: "2026-12-19T02:01:00.000Z",
    });
    mock.query.mockResolvedValueOnce([]); // lesson_progress completed_at
    mock.one.mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" }); // profile timezone
    mock.query.mockResolvedValueOnce([]); // daily_activity
    mock.query.mockResolvedValueOnce([]); // recent

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalAttempts).toBe(2);
    expect(data.first.overallScore).toBe(60);
    expect(data.first.attemptNo).toBe(1);
    expect(data.best.overallScore).toBe(90);
    expect(data.latest.attemptNo).toBe(2);
  });

  it("xử lý race condition double-click (ON CONFLICT DO NOTHING) trả 200 không abort transaction", async () => {
    setupLessonLookup();
    mock.query.mockResolvedValueOnce([]); // existing
    mock.query.mockResolvedValueOnce([
      { type: "mcq", score: 75, created_at: "2026-12-19T01:00:00.000Z", answers: { version: 1, practiceMode: false, items: [] } },
    ]);
    mock.one.mockResolvedValueOnce(null); // no summary
    mock.one.mockResolvedValueOnce(null); // ON CONFLICT DO NOTHING -> returning null
    mock.query.mockResolvedValueOnce([
      {
        id: "res-race",
        attempt_no: 1,
        mcq_score: "75.00",
        gap_score: null,
        dictation_score: null,
        summary_score: null,
        overall_score: "75.00",
        error_stats: { "final-sound": 0, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 },
        missed_segment_ids: [],
        missed_details: [],
        created_at: "2026-12-19T01:05:00.000Z",
      },
    ]); // refreshed history
    mock.query.mockResolvedValueOnce([]); // recent

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totalAttempts).toBe(1);
    expect(data.latest.id).toBe("res-race");
  });

  it("trả 413 khi body vượt quá 4096 byte", async () => {
    const huge = JSON.stringify({ slug: "standup-delay-b1", version: 1, pad: "x".repeat(5000) });
    const req = new Request("http://localhost:8050/api/listening-result", {
      method: "POST",
      headers: { origin: "http://localhost:8050", "content-type": "application/json" },
      body: huge,
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
  });

  it("trả 400 khi version lớn hơn bản published", async () => {
    mock.one.mockResolvedValueOnce({ id: "lesson-1", published: 1 });
    const res = await POST(makeRequest({ slug: "standup-delay-b1", version: 2 }));
    expect(res.status).toBe(400);
  });

  it("không cộng trùng lessons_done khi bài đã có completed_at từ trước", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 1 })
      .mockResolvedValueOnce({ content_version: 1, completed_at: "2026-12-18T10:00:00.000Z" })
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });
    mock.query.mockResolvedValueOnce([]); // existing listening_test_result
    mock.query.mockResolvedValueOnce([
      { type: "mcq", score: 85, created_at: "2026-12-19T01:00:00.000Z", answers: { version: 1, practiceMode: false, items: [] } },
    ]);
    mock.one.mockResolvedValueOnce(null); // no summary
    mock.one.mockResolvedValueOnce({
      id: "res-repeat",
      attempt_no: 1,
      mcq_score: "85.00",
      gap_score: null,
      dictation_score: null,
      summary_score: null,
      overall_score: "85.00",
      error_stats: { "final-sound": 0, "weak-form": 0, linking: 0, "number-name": 0, "word-miss": 0 },
      missed_segment_ids: [],
      missed_details: [],
      created_at: "2026-12-19T01:05:00.000Z",
    });
    mock.query.mockResolvedValueOnce([]); // recent lessons

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(
      mock.query.mock.calls.some(([sql]) => String(sql).includes("insert into public.daily_activity")),
    ).toBe(false);
  });
});
