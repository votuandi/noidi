import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), deleteAccount: vi.fn(), deleteCookie: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ delete: mock.deleteCookie }) }));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("../../../../lib/privacy/account", () => ({ deleteUserAccount: mock.deleteAccount }));
import { POST } from "./route";

const user = { id: "user-id" };
const request = (body: unknown = { confirm: "XÓA TÀI KHOẢN" }, origin: string | null = "http://localhost:8050") =>
  new Request("http://localhost:8050/api/account/delete", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.deleteAccount.mockResolvedValue({ deletedFiles: 1 });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it("chặn Origin sai, chưa đăng nhập, body quá lớn", async () => {
  expect((await POST(request(undefined, null))).status).toBe(403);
  expect((await POST(request(undefined, "https://evil.test"))).status).toBe(403);
  expect((await POST(request("a".repeat(1025)))).status).toBe(413);
  mock.getCurrentUser.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(mock.deleteAccount).not.toHaveBeenCalled();
});

it("sai chuỗi xác nhận → 400, không xóa gì", async () => {
  for (const body of ["{", "null", {}, { confirm: "xóa" }, { confirm: true }]) {
    expect((await POST(request(body))).status).toBe(400);
  }
  expect(mock.deleteAccount).not.toHaveBeenCalled();
  expect(mock.deleteCookie).not.toHaveBeenCalled();
});

it("xóa đúng tài khoản trong phiên (bỏ qua userId) và xóa cookie", async () => {
  const response = await POST(request({ confirm: "xoa tai khoan", userId: "victim" }));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ ok: true });
  expect(mock.deleteAccount.mock.calls).toEqual([[user]]);
  expect(mock.deleteCookie).toHaveBeenCalledWith("noidi_session");
});

it("xóa lỗi → 500 và vẫn giữ phiên để thử lại", async () => {
  mock.deleteAccount.mockRejectedValue(new Error("secret"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("secret");
  expect(mock.deleteCookie).not.toHaveBeenCalled();
});
