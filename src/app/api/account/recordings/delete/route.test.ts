import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), deleteAll: vi.fn() }));
vi.mock("../../../../../lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("../../../../../lib/privacy/account", () => ({ deleteAllUserRecordings: mock.deleteAll }));
import { POST } from "./route";

const user = { id: "user-id" };
const request = (origin: string | null = "http://localhost:8050", body = "{}") =>
  new Request("http://localhost:8050/api/account/recordings/delete", { method: "POST", body, headers: origin ? { origin } : {} });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.deleteAll.mockResolvedValue({ deletedFiles: 2, clearedRows: 1 });
});
afterEach(() => vi.unstubAllEnvs());

it("chặn Origin sai và người chưa đăng nhập", async () => {
  expect((await POST(request(null))).status).toBe(403);
  expect((await POST(request("https://evil.test"))).status).toBe(403);
  mock.getCurrentUser.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
  expect(mock.deleteAll).not.toHaveBeenCalled();
});

it("chỉ xóa của người trong phiên, bỏ qua userId trong body", async () => {
  const response = await POST(request(undefined, JSON.stringify({ userId: "victim" })));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ ok: true, deletedFiles: 2, clearedRows: 1 });
  expect(mock.deleteAll.mock.calls).toEqual([[user]]);
});

it("trả 500 khi xóa lỗi", async () => {
  mock.deleteAll.mockRejectedValue(new Error("secret"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("secret");
});
