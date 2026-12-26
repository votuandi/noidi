import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { runScheduledReminders, sendAdminTestReminder } from "./dispatch";
const mock = vi.hoisted(() => ({
  claims: new Set<string>(),
  committed: new Set<string>(),
  query: vi.fn(),
  one: vi.fn(),
  push: vi.fn(),
  mail: vi.fn(),
}));
vi.mock("../../lib/db", () => ({
  system: async (fn: CallableFunction) => {
    const result = await fn(mock);
    if (result?.claimId) mock.committed.add(result.claimId);
    return result;
  },
}));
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
  mock.claims.clear();
  mock.committed.clear();
  vi.stubEnv("APP_URL", "https://example.com");
  mock.query.mockImplementation((sql: string) =>
    sql.includes("join auth.users")
      ? [user]
      : sql.startsWith("select id,endpoint")
        ? [{ id: "sub", endpoint: "abc" }]
        : [],
  );
  mock.one.mockImplementation((sql: string, values: string[]) => {
    if (sql.includes("on conflict do nothing returning id")) {
      const [id, sent, target] = values;
      const key = id + "/" + sent;
      const slot = id + "/target/" + target;
      if (mock.claims.has(key) || mock.claims.has(slot)) return null;
      mock.claims.add(key);
      mock.claims.add(slot);
      return { id: key };
    }
    if (sql.includes("from public.lesson l")) return { slug: "a", title: "A" };
    return { minutes: 2 };
  });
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
    ["sub", "abc"],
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
it("bỏ qua khi tắt hoặc đã đạt mục tiêu trước nửa đêm", async () => {
  mock.query.mockResolvedValueOnce([{ ...user, reminder_enabled: false }]);
  expect((await run()).skipped).toBe(1);
  mock.query.mockResolvedValueOnce([{ ...user, reminder_time: "23:59" }]);
  mock.one.mockResolvedValueOnce({ minutes: 15 });
  const report = await runScheduledReminders({
    now: new Date("2026-12-27T00:00Z"),
  });
  expect(report.skipped).toBe(1);
  expect(mock.one.mock.calls[0][1][1]).toBe("2026-12-26");
  expect(mock.push).not.toHaveBeenCalled();
  expect(mock.mail).not.toHaveBeenCalled();
});
it("hai cron đồng thời chỉ một lượt được gửi", async () => {
  mock.push.mockImplementation(async () => {
    expect(mock.committed.has("u/2026-12-26")).toBe(true);
    return { ok: true };
  });
  const reports = await Promise.all([run(), run()]);
  expect(reports.map((r) => r.sentPush).sort()).toEqual([0, 1]);
  expect(mock.push).toHaveBeenCalledTimes(1);
  expect(mock.one.mock.invocationCallOrder[2]).toBeLessThan(
    mock.push.mock.invocationCallOrder[0],
  );
});
it("timeout sau khi kết nối push giữ pending và không chuyển email", async () => {
  mock.push.mockResolvedValue({ ok: false, gone: false, ambiguous: true });
  await run();
  expect(mock.query).toHaveBeenCalledWith(
    expect.stringContaining("update public.reminder_log"),
    ["u/2026-12-26", "push", "pending", "a", "delivery_unknown"],
  );
  expect((await run()).skipped).toBe(1);
  expect(mock.mail).not.toHaveBeenCalled();
  expect(mock.push).toHaveBeenCalledTimes(1);
});
it("SMTP nhận rồi ghi log lỗi vẫn không gửi lại", async () => {
  mock.push.mockResolvedValue({ ok: false, gone: false, status: 503 });
  const original = mock.query.getMockImplementation()!;
  mock.query.mockImplementation((sql: string) => {
    if (sql.startsWith("update public.reminder_log")) throw Error();
    return original(sql);
  });
  expect((await run()).failed).toBe(1);
  expect((await run()).skipped).toBe(1);
  expect(mock.mail).toHaveBeenCalledTimes(1);
  expect(mock.push).toHaveBeenCalledTimes(1);
});
it.each([
  [550, "failed"],
  [undefined, "pending"],
])("SMTP lỗi %s", async (responseCode, status) => {
  mock.push.mockResolvedValue({ ok: false, gone: false, status: 403 });
  mock.mail.mockRejectedValue({ responseCode });
  await run();
  expect(mock.query.mock.lastCall?.[1][2]).toBe(status);
});
it("tối đa ba push đồng thời và vẫn gửi người tiếp theo", async () => {
  mock.query
    .mockResolvedValueOnce([user, { ...user, id: "b" }])
    .mockResolvedValueOnce(Array.from({ length: 10 }, (_, id) => ({ id })));
  let active = 0,
    peak = 0;
  mock.push.mockImplementation(async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 2));
    active--;
    return { ok: true };
  });
  expect((await run()).sentPush).toBe(2);
  expect(peak).toBe(3);
  expect(mock.push).toHaveBeenCalledTimes(11);
  expect(mock.query.mock.calls[0][0]).toContain("limit 200");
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

it("đổi từ 23:59 sang 00:05 sau khi đã gửi lúc 00:00 không gửi lần hai", async () => {
  const profile = {
    ...user,
    timezone: "Asia/Ho_Chi_Minh",
    reminder_time: "23:59",
  };
  mock.query.mockResolvedValueOnce([profile]);
  expect(
    (await runScheduledReminders({ now: new Date("2026-12-25T17:00Z") }))
      .sentPush,
  ).toBe(1);
  expect(mock.one.mock.calls[0][1][1]).toBe("2026-12-25");
  expect(mock.one.mock.calls[1][1]).toEqual(["u", "2026-12-26", "2026-12-25"]);
  mock.query.mockResolvedValueOnce([{ ...profile, reminder_time: "00:05" }]);
  expect(
    (await runScheduledReminders({ now: new Date("2026-12-25T17:05Z") }))
      .skipped,
  ).toBe(1);
  expect(mock.one.mock.lastCall?.[1]).toEqual([
    "u",
    "2026-12-26",
    "2026-12-26",
  ]);
  expect(mock.push).toHaveBeenCalledTimes(1);
  expect(mock.mail).not.toHaveBeenCalled();
});
it("lỗi DNS trước kết nối chuyển sang email và ghi sent", async () => {
  mock.push.mockResolvedValue({
    ok: false,
    gone: false,
    ambiguous: false,
    error: "ENOTFOUND",
  });
  expect((await run()).sentEmail).toBe(1);
  expect(mock.mail).toHaveBeenCalledTimes(1);
  expect(mock.query).toHaveBeenCalledWith(
    expect.stringContaining("update public.reminder_log"),
    ["u/2026-12-26", "email", "sent", "a", null],
  );
});
