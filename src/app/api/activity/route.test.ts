import { it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
const mock = vi.hoisted(() => ({
  user: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
}));
vi.mock("../../../lib/auth/session", () => ({ getCurrentUser: mock.user }));
vi.mock("../../../lib/db", () => ({
  withUser: (_: unknown, fn: CallableFunction) => fn(mock),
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
  expect((await send({ seconds: 1, source: "other" })).status).toBe(400);
});
it("giới hạn 4 giờ, trả mục tiêu và chuỗi", async () => {
  mock.one.mockResolvedValue({ timezone: "UTC", daily_minutes: 10 });
  mock.query
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      {
        date: new Date().toISOString().slice(0, 10),
        active_seconds: 14400,
        minutes: 240,
      },
    ]);
  const r = await send({ seconds: 15, source: "audio" });
  expect(await r.json()).toEqual({
    minutes: 240,
    activeSeconds: 14400,
    dailyGoalMinutes: 10,
    goalMet: true,
    streakDays: 1,
  });
  expect(mock.query.mock.calls[0][0]).toContain("least(14400");
});
