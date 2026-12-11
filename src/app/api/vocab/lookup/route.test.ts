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

const user = { id: "user-1" };
const SAMPLE_PAYLOAD = {
  id: "standup-delay-b1",
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 100,
      endMs: 3000,
      text: "We finished staging early.",
      words: [
        { t: "We", s: 100, e: 300, ipa: "/wiː/" },
        { t: "finished", s: 320, e: 900, ipa: "/ˈfɪnɪʃt/" },
        { t: "staging", s: 920, e: 1600, ipa: "/ˈsteɪdʒɪŋ/" },
        { t: "early.", s: 1620, e: 2200, ipa: "/ˈɜːrli/" },
      ],
    },
  ],
  vocab: [
    {
      term: "finished",
      ipa: "/ˈfɪnɪʃt/",
      vi: "Đã hoàn thành",
      segmentId: "s1",
      startMs: 320,
      endMs: 900,
    },
  ],
};

const baseBody = {
  slug: "standup-delay-b1",
  version: 2,
  segmentId: "s1",
  fromWord: 1,
  toWord: 1,
  requestId: "req_12345678",
};

function makeRequest(bodyText = JSON.stringify(baseBody), origin: string | null = "http://localhost:8050") {
  return new Request("http://localhost:8050/api/vocab/lookup", {
    method: "POST",
    body: bodyText,
    headers: origin ? { origin } : {},
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  vi.stubEnv("NOIDI_LOOKUP_ENABLED", "0");
  vi.stubEnv("NOIDI_LOOKUP_FAKE", "0");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_u, fn) => fn({ one: mock.one, query: mock.query }));
});

describe("POST /api/vocab/lookup", () => {
  it("kiểm Origin trước phiên đăng nhập (403)", async () => {
    for (const origin of [null, "https://evil.test"]) {
      expect((await POST(makeRequest(undefined, origin))).status).toBe(403);
    }
    expect(mock.getCurrentUser).not.toHaveBeenCalled();
  });

  it("yêu cầu đăng nhập (401)", async () => {
    mock.getCurrentUser.mockResolvedValue(null);
    expect((await POST(makeRequest())).status).toBe(401);
  });

  it("chặn body vượt 1024 byte (413) và body sai (400)", async () => {
    expect((await POST(makeRequest("a".repeat(1025)))).status).toBe(413);
    expect((await POST(makeRequest("{"))).status).toBe(400);
    expect((await POST(makeRequest(JSON.stringify({ ...baseBody, requestId: "short" })))).status).toBe(400);
  });

  it("trả 404 khi bài chưa published hoặc client giả version khác phiên bản ghim", async () => {
    mock.one.mockResolvedValueOnce(null);
    expect((await POST(makeRequest())).status).toBe(404);

    // Client gửi version 2 nhưng học viên đang ghim version 1
    mock.one.mockReset();
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce({ content_version: 1, completed_at: null });
    expect((await POST(makeRequest())).status).toBe(404);
  });

  it("trả 404 khi segment không tồn tại và 400 khi chỉ số từ ngoài biên", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });
    expect((await POST(makeRequest(JSON.stringify({ ...baseBody, segmentId: "s9" })))).status).toBe(404);

    mock.one.mockReset();
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });
    expect((await POST(makeRequest(JSON.stringify({ ...baseBody, fromWord: 0, toWord: 99 })))).status).toBe(400);
  });

  it("ưu tiên nghĩa đã duyệt (200) kèm no-store và gọi record_vocab_lookup", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce({ found: 1 })
      .mockResolvedValueOnce({ recorded: true });

    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      term: "finished",
      termKey: "finished",
      ipa: "/ˈfɪnɪʃt/",
      meaningVi: "Đã hoàn thành",
      meaningSource: "approved",
      saved: true,
      wordStartMs: 320,
      wordEndMs: 900,
      sentenceStartMs: 100,
      sentenceEndMs: 3000,
      contextText: "We finished staging early.",
    });
    expect(mock.one).toHaveBeenLastCalledWith(
      "select public.record_vocab_lookup($1, $2, $3, $4) as recorded",
      ["lesson-1", "finished", "finished", expect.stringMatching(/^[0-9a-f]{64}$/)],
    );
  });

  it("trả nghĩa từ vocab_lookup_cache khi cache hit mà không cần bật mạng", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ipa: "/ˈsteɪdʒɪŋ/", meaning_vi: "Môi trường thử", meaning_source: "auto_dict" })
      .mockResolvedValueOnce({ recorded: true });

    const res = await POST(makeRequest(JSON.stringify({ ...baseBody, fromWord: 2, toWord: 2 })));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      term: "staging",
      meaningVi: "Môi trường thử",
      meaningSource: "auto_dict",
      saved: false,
    });
  });

  it("trả 503 unavailable khi cache miss và NOIDI_LOOKUP_ENABLED đóng", async () => {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const res = await POST(makeRequest(JSON.stringify({ ...baseBody, fromWord: 2, toWord: 2 })));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "unavailable" });
  });

  it("trả 429 khi vượt quota cache-miss", async () => {
    vi.stubEnv("NOIDI_LOOKUP_FAKE", "1");
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ allowed: false });

    const res = await POST(makeRequest(JSON.stringify({ ...baseBody, fromWord: 2, toWord: 2 })));
    expect(res.status).toBe(429);
  });

  it("ghi cache và trả 200 khi cache miss với NOIDI_LOOKUP_FAKE=1", async () => {
    vi.stubEnv("NOIDI_LOOKUP_FAKE", "1");
    mock.one
      .mockResolvedValueOnce({ id: "lesson-1", published: 2 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ allowed: true })
      .mockResolvedValueOnce({ recorded: true });

    const res = await POST(makeRequest(JSON.stringify({ ...baseBody, fromWord: 2, toWord: 2 })));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      term: "staging",
      meaningSource: "auto_dict",
      meaningVi: "Nghĩa tự động (mẫu)",
    });
    expect(mock.query).toHaveBeenCalledWith(
      expect.stringContaining("upsert_vocab_lookup_cache"),
      expect.arrayContaining(["lesson-1", 2, "s1", "staging"]),
    );
  });
});
