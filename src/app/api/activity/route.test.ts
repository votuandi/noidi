vi.mock("server-only", () => ({}));
import { it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import type { PlaybackInterval } from "../../../features/habits/activity";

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

const midnightMs = Date.parse("2026-12-26T00:00:00+07:00");

it("kiểm origin, phiên, nguồn, kích thước và giây", async () => {
  expect((await send({}, "https://evil.com")).status).toBe(403);
  mock.user.mockResolvedValueOnce(null);
  expect((await send({})).status).toBe(401);
  expect((await send("x".repeat(513))).status).toBe(413);
  for (const seconds of [0, 1.5, 121])
    expect(
      (await send({ seconds, source: "audio", endedAtMs: midnightMs })).status,
    ).toBe(400);
  expect(
    (await send({ seconds: 1, source: "recording", endedAtMs: midnightMs }))
      .status,
  ).toBe(400);
  expect(
    (await send({ seconds: 1, source: "other", endedAtMs: midnightMs })).status,
  ).toBe(400);
});

it.each([undefined, 0, -1, 1.5, "123", null])(
  "từ chối endedAtMs thiếu hoặc không hợp lệ: %s",
  async (endedAtMs) => {
    expect(
      (await send({ seconds: 15, source: "audio", endedAtMs })).status,
    ).toBe(400);
  },
);

function playbackSession(previousSeconds = 0) {
  const date = "2026-12-26",
    yesterday = "2026-12-25";
  let recentIntervals: PlaybackInterval[] = [];
  const days = new Map([[yesterday, previousSeconds]]);
  mock.query
    .mockReset()
    .mockImplementation(async (sql: string, [, day, value, intervalsJson]) => {
      if (sql.includes("insert into public.daily_activity"))
        days.set(day, Math.min(14400, (days.get(day) ?? 0) + value));
      if (sql.includes("recent_intervals = $4::jsonb"))
        recentIntervals = JSON.parse(intervalsJson);
      return Array.from(days, ([d, active_seconds]) => ({
        date: d,
        active_seconds,
        minutes: Math.floor(active_seconds / 60),
      }));
    });

  async function play(
    seconds: number,
    end: number,
    arrival = end,
    expectedStatus = 200,
  ) {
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
        recentIntervals,
      });
    const response = await send({
      seconds,
      source: "audio",
      endedAtMs: midnightMs + end,
    });
    expect(response.status).toBe(expectedStatus);
    return response.json();
  }
  return { days, play };
}

it("gửi lại cùng gói sau 10s và 75s không cộng thêm; đảo thứ tự hai tab vẫn tính đúng 20s", async () => {
  const { play } = playbackSession();
  expect((await play(15, 20_000, 20_000)).activeSeconds).toBe(15); // [5, 20] trước
  expect((await play(15, 20_000, 30_000)).activeSeconds).toBe(15); // gửi lại sau 10s
  expect((await play(15, 20_000, 95_000)).activeSeconds).toBe(15); // gửi lại sau 75s
  expect((await play(15, 15_000, 96_000)).activeSeconds).toBe(20); // [0, 15] sau -> chỉ cộng [0, 5]
  expect(mock.query.mock.calls[0][0]).toContain("pg_advisory_xact_lock");
  expect(mock.query.mock.calls[1][0]).toContain("least(14400");
});

it("năm gói 120 giây gửi liên tiếp không vượt 120 giây", async () => {
  const { play, days } = playbackSession();
  for (let i = 0; i < 5; i++) await play(120, 180_000, 180_000 + i * 10);
  expect(days.get("2026-12-26")).toBe(120);
});

it("23:59:50 → 00:00:05 đến trễ 70 giây lúc 00:01:15 vẫn đạt 600 giây hôm qua và streak 1", async () => {
  const { days, play } = playbackSession(590);
  expect(await play(15, 5_000, 75_000)).toMatchObject({
    minutes: 0,
    activeSeconds: 5,
    streakDays: 1,
  });
  expect(days.get("2026-12-25")).toBe(600);
});

it("từ chối gói trễ quá 5 phút (400) và không cộng sang ngày mới", async () => {
  const { days, play } = playbackSession(590);
  await play(15, 5_000, 6 * 60_000, 400);
  expect(days.get("2026-12-25")).toBe(590);
  expect(days.get("2026-12-26")).toBeUndefined();
});

it("chuỗi 61 ngày không bị cắt ở ngày 60", async () => {
  const date = "2026-12-26";
  mock.one
    .mockResolvedValueOnce({ timezone: "UTC", daily_minutes: 10 })
    .mockResolvedValueOnce({
      date,
      yesterday: "2026-12-25",
      nowMs: midnightMs + 300_000,
      midnightMs,
      recentIntervals: [],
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
    await (
      await send({
        seconds: 15,
        source: "audio",
        endedAtMs: midnightMs + 300_000,
      })
    ).json(),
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
