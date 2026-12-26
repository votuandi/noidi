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
it.each([1.5, "123", null])(
  "từ chối endedAtMs không hợp lệ %s",
  async (endedAtMs) => {
    expect(
      (await send({ seconds: 15, source: "audio", endedAtMs })).status,
    ).toBe(400);
  },
);

const midnightMs = Date.parse("2026-12-26T00:00:00+07:00");
function playbackSession(previousSeconds = 0) {
  const date = "2026-12-26",
    yesterday = "2026-12-25";
  let lastActivityMs: number | null = null;
  const days = new Map([[yesterday, previousSeconds]]);
  mock.query
    .mockReset()
    .mockImplementation(async (sql: string, [, day, value]) => {
      if (sql.includes("insert into public.daily_activity"))
        days.set(day, Math.min(14400, (days.get(day) ?? 0) + value));
      if (sql.includes("set last_activity_at=greatest"))
        lastActivityMs = Math.max(lastActivityMs ?? 0, value);
      return Array.from(days, ([date, active_seconds]) => ({
        date,
        active_seconds,
        minutes: Math.floor(active_seconds / 60),
      }));
    });
  async function play(seconds: number, end: number, arrival = end) {
    mock.one
      .mockResolvedValueOnce({
        timezone: "Asia/Ho_Chi_Minh",
        daily_minutes: 10,
      })
      .mockResolvedValueOnce({
        date,
        yesterday,
        midnightMs,
        nowMs: midnightMs + arrival,
        lastActivityMs,
      });
    const response = await send({
      seconds,
      source: "audio",
      endedAtMs: midnightMs + end,
    });
    expect(response.status).toBe(200);
    return response.json();
  }
  return { days, play };
}
it("bỏ qua gói gửi lại sau 10 giây và phần trùng ở tab thứ hai", async () => {
  const { play } = playbackSession();
  expect((await play(15, 15000)).activeSeconds).toBe(15);
  expect((await play(15, 15000, 25000)).activeSeconds).toBe(15);
  expect((await play(15, 20000, 26000)).activeSeconds).toBe(20);
  expect(mock.query.mock.calls[0][0]).toContain("pg_advisory_xact_lock");
  expect(mock.query.mock.calls[1][0]).toContain("least(14400");
});
it("năm gói 120 giây gửi liên tiếp không vượt 120 giây", async () => {
  const { play, days } = playbackSession();
  for (let i = 0; i < 5; i++) await play(120, 180000 + i * 10);
  expect(days.get("2026-12-26")).toBe(120);
});
it("23:59:50 → 00:00:05 đến lúc 00:00:15 vẫn đạt 600 giây hôm qua", async () => {
  const { days, play } = playbackSession(590);
  expect(await play(15, 5000, 15000)).toMatchObject({
    minutes: 0,
    activeSeconds: 5,
    streakDays: 1,
  });
  expect(days.get("2026-12-25")).toBe(600);
});
it("chuỗi 61 ngày không bị cắt ở ngày 60", async () => {
  const date = "2026-12-26";
  mock.one
    .mockResolvedValueOnce({ timezone: "UTC", daily_minutes: 10 })
    .mockResolvedValueOnce({
      date,
      nowMs: midnightMs + 300000,
      midnightMs,
      lastActivityMs: null,
    });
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
      const endedAtMs = Date.now() - 1000;
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          send({ seconds: 120, source: "audio", endedAtMs }),
        ),
      );
      expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      const row = await system((db) =>
        db.one<{ seconds: number }>(
          "select sum(active_seconds)::int as seconds from public.daily_activity where user_id=$1",
          [user.id],
        ),
      );
      expect(row?.seconds).toBe(120);
    } finally {
      mock.transaction.mockReset();
      await system((db) =>
        db.query("delete from auth.users where id=$1", [user.id]),
      );
    }
  },
);
