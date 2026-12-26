import { it, expect, vi } from "vitest";
import { POST } from "./route";
const mock = vi.hoisted(() => ({ user: vi.fn(), send: vi.fn() }));
vi.mock("../../../../../lib/auth/session", () => ({
  getCurrentUser: mock.user,
}));
vi.mock("../../../../../features/habits/dispatch", () => ({
  sendAdminTestReminder: mock.send,
}));
it("chỉ gửi tới admin hiện tại", async () => {
  vi.stubEnv("APP_URL", "https://example.com");
  const send = (origin = "https://example.com") =>
    POST(
      new Request("https://example.com/api/admin/reminders/test", {
        method: "POST",
        headers: { origin },
        body: JSON.stringify({ userId: "evil", email: "evil@example.com" }),
      }),
    );
  expect((await send("https://evil.com")).status).toBe(403);
  expect((await send()).status).toBe(401);
  mock.user.mockResolvedValue({ isAdmin: false });
  expect((await send()).status).toBe(403);
  const admin = { id: "admin", email: "me@example.com", isAdmin: true };
  mock.user.mockResolvedValue(admin);
  mock.send.mockResolvedValue({ ok: true });
  expect((await send()).status).toBe(200);
  expect(mock.send).toHaveBeenCalledExactlyOnceWith(admin);
  vi.unstubAllEnvs();
});
