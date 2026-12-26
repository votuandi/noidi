import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ cleanup: vi.fn() }));
vi.mock("../../../../lib/privacy/cleanup", () => ({ cleanupExpiredRecordings: mock.cleanup }));
import { GET } from "./route";

const SECRET = "0123456789abcdef";
const request = (authorization?: string) =>
  new Request("http://localhost:8050/api/cron/cleanup-recordings", { headers: authorization ? { authorization } : {} });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CRON_SECRET", SECRET);
});
afterEach(() => vi.unstubAllEnvs());

it.each(["", "   ", "ngan", "a".repeat(15)])("fail-closed 503 khi CRON_SECRET là %j", async (secret) => {
  vi.stubEnv("CRON_SECRET", secret);
  const response = await GET(request(`Bearer ${secret}`));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, error: "cron_not_configured" });
  expect(mock.cleanup).not.toHaveBeenCalled();
});

it("503 khi thiếu hẳn CRON_SECRET", async () => {
  vi.stubEnv("CRON_SECRET", undefined);
  expect((await GET(request("Bearer undefined"))).status).toBe(503);
});

it.each([undefined, SECRET, `Basic ${SECRET}`, "Bearer ", "Bearer 0123456789abcdeX", `Bearer ${SECRET}x`, "Bearer é123456789abcde"])(
  "401 với header %j",
  async (header) => {
    const response = await GET(request(header));
    expect(response.status).toBe(401);
    expect(mock.cleanup).not.toHaveBeenCalled();
  },
);

it("chạy job và trả kết quả, kể cả khi có file lỗi", async () => {
  const result = { ok: false, runId: "r", deletedFiles: 2, clearedRows: 2, errors: ["Không xóa được 1 file (EACCES)"] };
  mock.cleanup.mockResolvedValue(result);
  const response = await GET(request(`Bearer ${SECRET}`));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual(result);
});

it("500 khi job ném lỗi", async () => {
  mock.cleanup.mockRejectedValue(new Error("secret"));
  const response = await GET(request(`Bearer ${SECRET}`));
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("secret");
});
