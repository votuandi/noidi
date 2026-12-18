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
  tests: {
    mcq: [
      {
        id: "q1",
        kind: "main-idea",
        question: "Cuộc trao đổi nói về gì?",
        options: ["A", "B", "C", "D"],
        answer: 0,
        segmentId: "s1",
        startMs: 0,
        endMs: 2000,
        explanation: "Giải thích cho câu 1.",
      },
      {
        id: "q2",
        kind: "detail",
        question: "Cần thêm mấy ngày?",
        options: ["1", "2", "3", "4"],
        answer: 1,
        segmentId: "s2",
        startMs: 2500,
        endMs: 5000,
      },
    ],
    gaps: [
      {
        id: "g1",
        segmentId: "s1",
        wordStart: 2,
        wordCount: 1,
        kind: "final-ed",
        answers: ["finished", "completed"],
      },
      {
        id: "g2",
        segmentId: "s2",
        wordStart: 1,
        wordCount: 1,
        kind: "proper-noun",
        answers: ["Singapore"],
      },
    ],
  },
};

const VALID_BODY = {
  type: "mcq",
  slug: "standup-delay-b1",
  version: 1,
  practiceMode: false,
  answers: { q1: 0, q2: 2 },
};

const VALID_GAP_BODY = {
  type: "gap",
  slug: "standup-delay-b1",
  version: 1,
  answers: { g1: "completed", g2: "Singapre" },
};

function makeRequest(body: unknown = VALID_BODY, origin: string | null = "http://localhost:8050") {
  return new Request("http://localhost:8050/api/test-attempt", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });
}

function setupDb(
  payload: unknown = SAMPLE_PAYLOAD,
  progress: { content_version: number | null; completed_at: string | null } | null = {
    content_version: 1,
    completed_at: null,
  },
  published = 2,
) {
  mock.one
    .mockReset()
    .mockResolvedValueOnce({ id: "lesson-1", published })
    .mockResolvedValueOnce(progress)
    .mockResolvedValueOnce({ payload });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue({ id: "user-1" });
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  setupDb();
});

describe("POST /api/test-attempt", () => {
  it("checks origin before authentication", async () => {
    const res = await POST(makeRequest(VALID_BODY, null));
    expect(res.status).toBe(403);
    expect(mock.getCurrentUser).not.toHaveBeenCalled();
  });

  it("requires authentication and limits payload size to 8192 bytes", async () => {
    mock.getCurrentUser.mockResolvedValueOnce(null);
    expect((await POST(makeRequest())).status).toBe(401);
    expect((await POST(makeRequest("a".repeat(8193)))).status).toBe(413);
  });

  it("rejects malformed JSON, extra score field, bad indices, and bad slug", async () => {
    expect((await POST(makeRequest("{"))).status).toBe(400);
    expect((await POST(makeRequest({ ...VALID_BODY, score: 100 }))).status).toBe(400);
    expect((await POST(makeRequest({ ...VALID_BODY, answers: { q1: 4, q2: 1 } }))).status).toBe(400);
    expect((await POST(makeRequest({ ...VALID_BODY, slug: "../draft" }))).status).toBe(404);
  });

  it("returns 404 when lesson is not published or has no MCQ", async () => {
    mock.one.mockReset().mockResolvedValueOnce(null);
    expect((await POST(makeRequest())).status).toBe(404);

    setupDb({ segments: SAMPLE_PAYLOAD.segments, tests: { mcq: [] } });
    expect((await POST(makeRequest())).status).toBe(404);
  });

  it("returns 400 when version exceeds published, content missing, or answers missing/extra", async () => {
    setupDb(SAMPLE_PAYLOAD, null, 1);
    expect((await POST(makeRequest({ ...VALID_BODY, version: 2 }))).status).toBe(400);

    mock.one
      .mockReset()
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    expect((await POST(makeRequest())).status).toBe(400);

    setupDb();
    expect((await POST(makeRequest({ ...VALID_BODY, answers: { q1: 0 } }))).status).toBe(400);

    setupDb();
    expect((await POST(makeRequest({ ...VALID_BODY, answers: { q1: 0, q2: 1, q3: 0 } }))).status).toBe(400);
  });

  it("grades on server using pinned version and persists test_attempt", async () => {
    const pinnedPayload = {
      ...SAMPLE_PAYLOAD,
      tests: {
        mcq: [
          { ...SAMPLE_PAYLOAD.tests.mcq[0], answer: 0 },
          { ...SAMPLE_PAYLOAD.tests.mcq[1], answer: 2 },
        ],
      },
    };
    setupDb(pinnedPayload, { content_version: 2, completed_at: null }, 2);

    const res = await POST(makeRequest({ ...VALID_BODY, version: 1, practiceMode: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const data = await res.json();
    expect(data).toMatchObject({
      score: 100,
      correctCount: 2,
      totalCount: 2,
    });
    expect(data.results[0].explanation).toBe("Giải thích cho câu 1.");
    expect(data.results[1].explanation).toBe("Phần kiểm thử tốn thêm hai ngày.");

    expect(mock.one).toHaveBeenLastCalledWith(
      expect.stringContaining("from public.lesson_content"),
      ["lesson-1", 2],
    );
    expect(mock.query).toHaveBeenCalledWith(
      expect.stringContaining("insert into public.test_attempt"),
      [
        "user-1",
        "lesson-1",
        JSON.stringify({
          version: 2,
          practiceMode: true,
          items: [
            { id: "q1", selected: 0, correct: true, segmentId: "s1" },
            { id: "q2", selected: 2, correct: true, segmentId: "s2" },
          ],
        }),
        100,
      ],
    );
  });

  it("hides database errors with empty 500 response", async () => {
    mock.withUser.mockRejectedValueOnce(new Error("db secret"));
    const res = await POST(makeRequest());
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("");
  });

  describe("type: gap", () => {
    it("grades gap answers on server using pinned version and persists byGroup", async () => {
      setupDb(SAMPLE_PAYLOAD, { content_version: 2, completed_at: null }, 2);

      const res = await POST(makeRequest(VALID_GAP_BODY));
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");

      const data = await res.json();
      expect(data).toMatchObject({
        score: 100,
        correctCount: 1,
        nearCount: 1,
        wrongCount: 0,
        totalCount: 2,
        byGroup: {
          "final-sound": { correct: 1, near: 0, wrong: 0, total: 1, accuracy: 100 },
          "number-name": { correct: 0, near: 1, wrong: 0, total: 1, accuracy: 100 },
        },
      });
      expect(data.results[0]).toMatchObject({
        id: "g1",
        status: "correct",
        canonicalAnswer: "finished",
        acceptedAnswers: ["finished", "completed"],
      });
      expect(data.results[1]).toMatchObject({
        id: "g2",
        status: "near",
        canonicalAnswer: "Singapore",
      });

      expect(mock.one).toHaveBeenLastCalledWith(
        expect.stringContaining("from public.lesson_content"),
        ["lesson-1", 2],
      );
      expect(mock.query).toHaveBeenCalledWith(
        expect.stringContaining("'gap'"),
        [
          "user-1",
          "lesson-1",
          JSON.stringify({
            version: 2,
            items: [
              {
                id: "g1",
                segmentId: "s1",
                kind: "final-ed",
                group: "final-sound",
                input: "completed",
                status: "correct",
              },
              {
                id: "g2",
                segmentId: "s2",
                kind: "proper-noun",
                group: "number-name",
                input: "Singapre",
                status: "near",
              },
            ],
            byGroup: {
              "final-sound": { correct: 1, near: 0, wrong: 0, total: 1, accuracy: 100 },
              "number-name": { correct: 0, near: 1, wrong: 0, total: 1, accuracy: 100 },
            },
          }),
          100,
        ],
      );
    });

    it("rejects extra score field, overlong strings, and missing/extra gap ids", async () => {
      expect((await POST(makeRequest({ ...VALID_GAP_BODY, score: 100 }))).status).toBe(400);
      expect(
        (await POST(makeRequest({ ...VALID_GAP_BODY, answers: { g1: "a".repeat(121), g2: "" } })))
          .status,
      ).toBe(400);

      setupDb();
      expect((await POST(makeRequest({ ...VALID_GAP_BODY, answers: { g1: "finished" } }))).status).toBe(
        400,
      );

      setupDb();
      expect(
        (await POST(makeRequest({ ...VALID_GAP_BODY, answers: { g1: "finished", g2: "Singapore", g3: "x" } })))
          .status,
      ).toBe(400);
    });

    it("returns 404 when lesson is draft or has no gaps", async () => {
      mock.one.mockReset().mockResolvedValueOnce(null);
      expect((await POST(makeRequest(VALID_GAP_BODY))).status).toBe(404);

      setupDb({ segments: SAMPLE_PAYLOAD.segments, tests: { mcq: SAMPLE_PAYLOAD.tests.mcq, gaps: [] } });
      expect((await POST(makeRequest(VALID_GAP_BODY))).status).toBe(404);
    });
  });

  describe("type: dictation", () => {
    const DICTATION_PAYLOAD = {
      segments: [
        {
          id: "s1",
          speaker: "A",
          startMs: 0,
          endMs: 2500,
          text: "I finished the reports.",
          vi: "Tôi đã xong các báo cáo.",
          words: [
            { t: "I", s: 50, e: 200 },
            { t: "finished", s: 250, e: 850 },
            { t: "the", s: 900, e: 1050, weak: true },
            { t: "reports.", s: 1100, e: 2200 },
          ],
        },
        {
          id: "s2",
          speaker: "B",
          startMs: 3000,
          endMs: 5200,
          text: "We can't wait.",
          vi: "Chúng ta không thể đợi.",
          words: [
            { t: "We", s: 3050, e: 3250 },
            { t: "can't", s: 3300, e: 3900 },
            { t: "wait.", s: 3950, e: 4800 },
          ],
        },
      ],
      tests: {
        dictation: [
          { id: "d1", segmentId: "s1" },
          { id: "d2", segmentId: "s2" },
        ],
      },
    };

    const VALID_DICTATION_BODY = {
      type: "dictation",
      slug: "standup-delay-b1",
      version: 1,
      answers: {
        d1: "I finish report",
        d2: "We cannot wait",
      },
    };

    it("grades dictation on server using pinnedVersion and persists test_attempt", async () => {
      setupDb(DICTATION_PAYLOAD, { content_version: 2, completed_at: null }, 2);

      const res = await POST(makeRequest(VALID_DICTATION_BODY));
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");

      const data = await res.json();
      expect(data).toMatchObject({
        totalSentences: 2,
        totalErrors: 3,
        byKind: {
          "missing-final-sound": 2,
          "missing-function-word": 1,
        },
      });
      // d1: 1/4 = 25%, d2: 4/4 = 100% -> avg = 62.5
      expect(data.score).toBe(62.5);

      expect(mock.one).toHaveBeenLastCalledWith(
        expect.stringContaining("from public.lesson_content"),
        ["lesson-1", 2],
      );
      expect(mock.query).toHaveBeenCalledWith(
        expect.stringContaining("'dictation'"),
        [
          "user-1",
          "lesson-1",
          expect.stringContaining('"missing-final-sound"'),
          62.5,
        ],
      );
    });

    it("accepts empty string answers with 0 score", async () => {
      setupDb(DICTATION_PAYLOAD, { content_version: 1, completed_at: null }, 1);
      const res = await POST(
        makeRequest({ ...VALID_DICTATION_BODY, answers: { d1: "", d2: "" } }),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.score).toBe(0);
    });

    it("rejects extra score field, overlong strings, control chars, and mismatched keys", async () => {
      expect((await POST(makeRequest({ ...VALID_DICTATION_BODY, score: 100 }))).status).toBe(400);
      expect(
        (
          await POST(
            makeRequest({ ...VALID_DICTATION_BODY, answers: { d1: "a".repeat(401), d2: "ok" } }),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await POST(
            makeRequest({ ...VALID_DICTATION_BODY, answers: { d1: "bad\u0000char", d2: "ok" } }),
          )
        ).status,
      ).toBe(400);

      setupDb(DICTATION_PAYLOAD);
      expect(
        (await POST(makeRequest({ ...VALID_DICTATION_BODY, answers: { d1: "only one" } }))).status,
      ).toBe(400);

      setupDb(DICTATION_PAYLOAD);
      expect(
        (
          await POST(
            makeRequest({
              ...VALID_DICTATION_BODY,
              answers: { d1: "a", d2: "b", d3: "extra" },
            }),
          )
        ).status,
      ).toBe(400);
    });

    it("returns 404 when lesson is draft or has no dictation", async () => {
      mock.one.mockReset().mockResolvedValueOnce(null);
      expect((await POST(makeRequest(VALID_DICTATION_BODY))).status).toBe(404);

      setupDb({ segments: DICTATION_PAYLOAD.segments, tests: { dictation: [] } });
      expect((await POST(makeRequest(VALID_DICTATION_BODY))).status).toBe(404);
    });
  });
});
