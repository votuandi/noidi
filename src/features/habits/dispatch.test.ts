import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { runScheduledReminders, sendAdminTestReminder } from "./dispatch";
const mock = vi.hoisted(() => ({
  query: vi.fn(),
  one: vi.fn(),
  push: vi.fn(),
  mail: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ system: (fn: CallableFunction) => fn(mock) }));
vi.mock("../../lib/push/web-push", () => ({
  getVapidConfig: () => ({}),
  sendWebPush: mock.push,
}));
vi.mock("../../lib/auth/email", () => ({ mailConfigured: () => true }));
vi.mock("./email", () => ({
  lessonPath: () => "/library",
  sendReminderEmail: mock.mail,
}));
const user = {
  id: "u",
  email: "u@example.com",
  timezone: "UTC",
  daily_minutes: 15,
  reminder_time: "10:00",
  reminder_enabled: true,
};
const run = () => runScheduledReminders({ now: new Date("2026-12-26T10:00Z") });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "https://example.com");
  mock.query.mockImplementation((sql: string) =>
    sql.includes("join auth.users")
      ? [user]
      : sql.startsWith("select id,endpoint")
        ? [{ id: "sub" }]
        : [],
  );
  mock.one.mockImplementation((sql: string) =>
    sql.includes("locked")
      ? { locked: true }
      : sql.includes("from public.lesson l")
        ? { slug: "a", title: "A" }
        : { minutes: 2, sent: false },
  );
  mock.push.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
});
it("410 xóa thiết bị, gửi email", async () => {
  mock.push.mockResolvedValue({ ok: false, gone: true });
  expect((await run()).sentEmail).toBe(1);
  expect(mock.query).toHaveBeenCalledWith(
    expect.stringContaining("delete from public.push_subscription"),
    ["sub", "u"],
  );
  expect(mock.mail).toHaveBeenCalledWith(
    user.email,
    expect.objectContaining({ todayMinutes: 2 }),
  );
});
it("push thành công không gửi email", async () => {
  expect((await run()).sentPush).toBe(1);
  expect(mock.mail).not.toHaveBeenCalled();
});
it("bỏ qua khi tắt, đủ phút, đã gửi hoặc đang bị khóa", async () => {
  mock.query.mockResolvedValueOnce([{ ...user, reminder_enabled: false }]);
  expect((await run()).skipped).toBe(1);
  for (const state of [{ sent: true }, { minutes: 15 }]) {
    mock.one
      .mockResolvedValueOnce({ locked: true })
      .mockResolvedValueOnce(state);
    expect((await run()).skipped).toBe(1);
  }
  mock.one.mockResolvedValueOnce({ locked: false });
  expect((await run()).skipped).toBe(1);
  expect(mock.push).not.toHaveBeenCalled();
  expect(mock.mail).not.toHaveBeenCalled();
});
it("23505 tính là đã gửi", async () => {
  mock.one.mockRejectedValueOnce({ code: "23505" });
  expect((await run()).skipped).toBe(1);
});
it("admin thử cả hai kênh", async () => {
  const report = await sendAdminTestReminder(user);
  expect(report).toMatchObject({
    push: { sent: 1 },
    email: { status: "sent" },
    lessonTitle: "A",
  });
  expect(mock.query).toHaveBeenCalledWith(
    expect.stringContaining("insert into public.reminder_log"),
    ["u", expect.any(String), "email", "sent", true, "a", null],
  );
});
