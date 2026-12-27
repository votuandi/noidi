import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  one: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mock.getCurrentUser,
}));
vi.mock("@/lib/db", () => ({
  withUser: mock.withUser,
}));

import { POST } from "./route";

const user = { id: "user-id", email: "user@noidi.test" };

function makeRequest(
  body = JSON.stringify({ slug: "standup-delay-b1", source: "today" }),
  origin: string | null = "http://localhost:8050",
) {
  return new Request("http://localhost:8050/api/lesson-session", {
    method: "POST",
    body,
    headers: origin ? { origin } : {},
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_u, fn) =>
    fn({ one: mock.one, query: mock.query }),
  );
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id" })
    .mockResolvedValueOnce(null);
});

describe("POST /api/lesson-session", () => {
  it("kiểm tra Origin trước khi gọi phiên đăng nhập (403)", async () => {
    for (const origin of [null, "https://evil.test"]) {
      expect((await POST(makeRequest(undefined, origin))).status).toBe(403);
    }
    expect(mock.getCurrentUser).not.toHaveBeenCalled();
  });

  it("trả 401 khi chưa đăng nhập", async () => {
    mock.getCurrentUser.mockResolvedValue(null);
    expect((await POST(makeRequest())).status).toBe(401);
  });

  it("trả 413 khi body vượt quá 512 bytes", async () => {
    expect((await POST(makeRequest("a".repeat(513)))).status).toBe(413);
  });

  it("trả 400 khi JSON lỗi, source lạ hoặc có khóa thừa", async () => {
    const invalidBodies = [
      "{bad",
      JSON.stringify({ slug: "standup-delay-b1", source: "email" }),
      JSON.stringify({ slug: "standup-delay-b1", source: "today", extra: 1 }),
      JSON.stringify({ slug: "standup-delay-b1" }),
    ];
    for (const body of invalidBodies) {
      expect((await POST(makeRequest(body))).status).toBe(400);
    }
  });

  it("trả 404 khi slug sai dạng hoặc bài chưa published", async () => {
    expect(
      (await POST(makeRequest(JSON.stringify({ slug: "../bad", source: "today" }))))
        .status,
    ).toBe(404);

    mock.one.mockReset();
    mock.one.mockResolvedValueOnce(null);
    expect((await POST(makeRequest())).status).toBe(404);
    expect(mock.query).not.toHaveBeenCalled();
  });

  it("khóa advisory lock trước khi kiểm tra 30 phút, ghi nhận phiên mới và trả 204 với Cache-Control: no-store", async () => {
    const order: string[] = [];
    mock.one.mockReset();
    mock.one
      .mockImplementationOnce(async () => {
        order.push("select_lesson");
        return { id: "lesson-id" };
      })
      .mockImplementationOnce(async () => {
        order.push("select_recent");
        return null;
      });
    mock.query.mockImplementation(async (sql: string) => {
      if (sql.includes("pg_advisory_xact_lock")) order.push("lock");
      if (sql.includes("insert into public.lesson_session_start")) order.push("insert");
      return [];
    });

    const res = await POST(makeRequest());
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(order).toEqual(["select_lesson", "lock", "select_recent", "insert"]);
    expect(mock.query).toHaveBeenNthCalledWith(
      1,
      "select pg_advisory_xact_lock(hashtext($1), hashtext($2))",
      [user.id, "lesson-id"],
    );
    expect(mock.query).toHaveBeenNthCalledWith(
      2,
      "insert into public.lesson_session_start (user_id, lesson_id, source) values ($1, $2, $3)",
      [user.id, "lesson-id", "today"],
    );
  });

  it("dedup trong 30 phút: vẫn khóa advisory lock, không chèn thêm và trả 204", async () => {
    mock.one.mockReset();
    mock.one
      .mockResolvedValueOnce({ id: "lesson-id" })
      .mockResolvedValueOnce({ "?column?": 1 });

    const res = await POST(makeRequest());
    expect(res.status).toBe(204);
    expect(mock.query).toHaveBeenCalledTimes(1);
    expect(mock.query).toHaveBeenCalledWith(
      "select pg_advisory_xact_lock(hashtext($1), hashtext($2))",
      [user.id, "lesson-id"],
    );
  });

  it("ẩn lỗi DB và trả 500", async () => {
    mock.withUser.mockRejectedValue(new Error("db failure"));
    const res = await POST(makeRequest());
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("");
  });
});
