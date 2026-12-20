import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  withUser: vi.fn(),
  one: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));

import { POST } from "./route";

function makeRequest(
  body: unknown = { seconds: 30 },
  origin: string | null = "http://localhost:8050",
) {
  return new Request("http://localhost:8050/api/commute/activity", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin, "content-type": "application/json" } : {},
  });
}

describe("POST /api/commute/activity", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_URL", "http://localhost:8050");
    mock.getCurrentUser.mockResolvedValue({ id: "user-1", email: "a@test.local" });
    mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one }));
  });

  it("rejects missing or mismatched origin before checking auth", async () => {
    const res1 = await POST(makeRequest({ seconds: 30 }, null));
    expect(res1.status).toBe(403);
    expect(mock.getCurrentUser).not.toHaveBeenCalled();

    const res2 = await POST(makeRequest({ seconds: 30 }, "https://evil.example"));
    expect(res2.status).toBe(403);
    expect(mock.getCurrentUser).not.toHaveBeenCalled();
  });

  it("returns 401 when unauthenticated", async () => {
    mock.getCurrentUser.mockResolvedValueOnce(null);
    const res = await POST(makeRequest({ seconds: 30 }));
    expect(res.status).toBe(401);
  });

  it("returns 413 when payload exceeds 512 bytes", async () => {
    const res = await POST(makeRequest("x".repeat(513)));
    expect(res.status).toBe(413);
  });

  it("returns 400 for malformed JSON or invalid seconds", async () => {
    for (const bad of [
      "{",
      [],
      {},
      { seconds: 0 },
      { seconds: -5 },
      { seconds: 121 },
      { seconds: 30.5 },
      { seconds: "30" },
    ]) {
      const res = await POST(makeRequest(bad));
      expect(res.status).toBe(400);
    }
    expect(mock.withUser).not.toHaveBeenCalled();
  });

  it("accumulates 40s then 30s into 1 whole commute minute", async () => {
    // Lần 1: chưa có dòng nào, gửi 40s -> 0 phút, 40s
    mock.one
      .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh", daily_minutes: 20 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ minutes: 0, commute_minutes: 0, commute_seconds: 40 });

    const res1 = await POST(makeRequest({ seconds: 40 }));
    expect(res1.status).toBe(200);
    expect(res1.headers.get("cache-control")).toBe("no-store");
    expect(await res1.json()).toEqual({
      minutes: 0,
      commuteMinutes: 0,
      commuteSeconds: 40,
      dailyGoalMinutes: 20,
    });
    expect(mock.one).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("insert into public.daily_activity"),
      ["user-1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 0, 40],
    );

    // Lần 2: đã có 40s (và 5 phút học từ phần khác), gửi thêm 30s -> 70s -> deltaMinutes = 1
    mock.one.mockReset();
    mock.one
      .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh", daily_minutes: 20 })
      .mockResolvedValueOnce({ minutes: 5, commute_minutes: 0, commute_seconds: 40 })
      .mockResolvedValueOnce({ minutes: 6, commute_minutes: 1, commute_seconds: 70 });

    const res2 = await POST(makeRequest({ seconds: 30 }));
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      minutes: 6,
      commuteMinutes: 1,
      commuteSeconds: 70,
      dailyGoalMinutes: 20,
    });
    expect(mock.one).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("insert into public.daily_activity"),
      ["user-1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 1, 70],
    );
  });

  it("caps daily commute seconds at 14400 seconds per day", async () => {
    // Còn 20s nữa chạm trần 14400s, gửi 120s -> chỉ cộng 20s (lên 14400s, +1 phút)
    mock.one
      .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh", daily_minutes: 15 })
      .mockResolvedValueOnce({ minutes: 245, commute_minutes: 239, commute_seconds: 14380 })
      .mockResolvedValueOnce({ minutes: 246, commute_minutes: 240, commute_seconds: 14400 });

    const res1 = await POST(makeRequest({ seconds: 120 }));
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      minutes: 246,
      commuteMinutes: 240,
      commuteSeconds: 14400,
      dailyGoalMinutes: 15,
    });
    expect(mock.one).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("insert into public.daily_activity"),
      ["user-1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 1, 14400],
    );

    // Đã chạm trần 14400s -> không ghi thêm
    mock.one.mockReset();
    mock.one
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ minutes: 246, commute_minutes: 240, commute_seconds: 14400 });

    const res2 = await POST(makeRequest({ seconds: 60 }));
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      minutes: 246,
      commuteMinutes: 240,
      commuteSeconds: 14400,
      dailyGoalMinutes: 15,
    });
    expect(mock.one).toHaveBeenCalledTimes(2);
  });

  it("hides internal database errors with 500", async () => {
    mock.withUser.mockRejectedValueOnce(new Error("sensitive db error"));
    const res = await POST(makeRequest({ seconds: 30 }));
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("");
  });
});
