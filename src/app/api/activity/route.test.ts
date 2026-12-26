vi.mock("server-only", () => ({}));
import { it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
const mock = vi.hoisted(() => ({
  user: vi.fn(),
  transaction: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
}));
vi.mock("../../../lib/auth/session", () => ({ getCurrentUser: mock.user }));
vi.mock("../../../lib/db", () => ({
  withUser: (user: unknown, fn: CallableFunction) =>
    mock.transaction.getMockImplementation()
      ? mock.transaction(user, fn)
      : fn(mock),
}));
const send = (body: unknown, origin = "https://example.com") =>
  POST(
    new Request("https://example.com/api/activity", {
      method: "POST",
      headers: { origin },
      body: JSON.stringify(body),
    }),
  );
beforeEach(() => {
  vi.stubEnv("APP_URL", "https://example.com");
  mock.user.mockResolvedValue({ id: "u" });
});
it("kiểm origin, phiên, nguồn, kích thước và giây", async () => {
  expect((await send({}, "https://evil.com")).status).toBe(403);
  mock.user.mockResolvedValueOnce(null);
  expect((await send({})).status).toBe(401);
  expect((await send("x".repeat(513))).status).toBe(413);
  for (const seconds of [0, 1.5, 121])
    expect((await send({ seconds, source: "audio" })).status).toBe(400);
  expect((await send({ seconds: 1, source: "recording" })).status).toBe(400);
  expect((await send({ seconds: 1, source: "other" })).status).toBe(400);
});
it.each([
  [null, 120],
  [0, 5],
  [3.9, 8],
  [-5, 0],
])(
  "giới hạn theo đồng hồ máy chủ, chênh lệch %s giây",
  async (elapsed, expected) => {
    mock.one
      .mockResolvedValueOnce({ timezone: "UTC", daily_minutes: 10 })
      .mockResolvedValueOnce({ date: "2026-12-26", elapsed, midnight: 500 });
    mock.query
      .mockReset()
      .mockResolvedValue([])
      .mockImplementation(async (sql: string) =>
        sql.includes("date >= current_date - 400")
          ? [{ date: "2026-12-26", minutes: 240, active_seconds: 14400 }]
          : [],
      );
    const response = await send({ seconds: 120, source: "audio" });
    expect(await response.json()).toMatchObject({
      activeSeconds: 14400,
      minutes: 240,
      goalMet: true,
      streakDays: 1,
    });
    expect(mock.query.mock.calls[0][0]).toContain("pg_advisory_xact_lock");
    expect(mock.query.mock.calls[1][0]).toContain("least(14400");
    expect(mock.query.mock.calls[1][1][2]).toBe(expected);
  },
);
it("23:59:50 → 00:00:05 đạt 600 giây hôm qua và ghi 5 giây hôm nay", async () => {
  mock.one
    .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh", daily_minutes: 10 })
    .mockResolvedValueOnce({
      date: "2026-12-26",
      yesterday: "2026-12-25",
      elapsed: 15,
      midnight: 5,
    });
  const days = new Map([["2026-12-25", 590]]);
  mock.query.mockImplementation(async (sql: string, [, date, seconds]) => {
    if (sql.includes("insert into public.daily_activity"))
      days.set(date, (days.get(date) ?? 0) + seconds);
    return Array.from(days, ([date, active_seconds]) => ({
      date,
      active_seconds,
      minutes: Math.floor(active_seconds / 60),
    }));
  });
  expect(
    await (await send({ seconds: 15, source: "audio" })).json(),
  ).toMatchObject({ minutes: 0, activeSeconds: 5, streakDays: 1 });
  expect(days.get("2026-12-25")).toBe(600);
});
it("chuỗi 61 ngày không bị cắt ở ngày 60", async () => {
  const date = "2026-12-26";
  mock.one
    .mockResolvedValueOnce({ timezone: "UTC", daily_minutes: 10 })
    .mockResolvedValueOnce({ date, elapsed: 15, midnight: 300 });
  mock.query.mockImplementation(async (sql: string) =>
    sql.includes("date >= current_date - 400")
      ? Array.from({ length: 61 }, (_, i) => ({
          date: new Date(Date.parse(date) - i * 86400000)
            .toISOString()
            .slice(0, 10),
          minutes: 10,
          active_seconds: 600,
        }))
      : [],
  );
  expect(
    await (await send({ seconds: 15, source: "audio" })).json(),
  ).toMatchObject({ streakDays: 61 });
});

it.runIf(process.env.NOIDI_DB_TESTS === "1")(
  "Postgres khóa các gói trùng từ nhiều tab",
  async () => {
    const { system, withUser } =
      await vi.importActual<typeof import("../../../lib/db")>(
        "../../../lib/db",
      );
    const user = {
      id: crypto.randomUUID(),
      email: crypto.randomUUID() + "@example.com",
    };
    await system((db) =>
      db.query("insert into auth.users(id,email) values($1,$2)", [
        user.id,
        user.email,
      ]),
    );
    try {
      mock.user.mockResolvedValue(user);
      mock.transaction.mockImplementation(withUser);
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          send({ seconds: 120, source: "audio" }),
        ),
      );
      expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      const row = await system((db) =>
        db.one<{ seconds: number }>(
          "select sum(active_seconds)::int as seconds from public.daily_activity where user_id=$1",
          [user.id],
        ),
      );
      expect(row?.seconds).toBeGreaterThanOrEqual(120);
      expect(row?.seconds).toBeLessThan(130);
    } finally {
      mock.transaction.mockReset();
      await system((db) =>
        db.query("delete from auth.users where id=$1", [user.id]),
      );
    }
  },
);
