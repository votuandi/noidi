import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), one: vi.fn(), query: vi.fn() }));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("../../../../lib/db", () => ({ withUser: mock.withUser }));
import { POST } from "./route";

const user = { id: "user-id" };
const consentAt = "2026-12-26T00:00:00.000Z";
const request = (body: unknown = { retentionDays: 7 }, origin: string | null = "http://localhost:8050") =>
  new Request("http://localhost:8050/api/settings/recording-retention", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: origin ? { origin } : {},
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  mock.one.mockResolvedValue({ recording_consent_at: consentAt });
});
afterEach(() => vi.unstubAllEnvs());

it("chặn Origin sai trước khi đọc phiên", async () => {
  for (const origin of [null, "https://evil.test"]) expect((await POST(request(undefined, origin))).status).toBe(403);
  expect(mock.getCurrentUser).not.toHaveBeenCalled();
});

it("yêu cầu đăng nhập và giới hạn body", async () => {
  expect((await POST(request("a".repeat(1025)))).status).toBe(413);
  mock.getCurrentUser.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
});

it("từ chối giá trị ngoài 0/7/30/90 và JSON sai", async () => {
  for (const body of ["{", "null", "[]", {}, ...[1, -7, 365, "30", null].map((retentionDays) => ({ retentionDays }))]) {
    expect((await POST(request(body))).status).toBe(400);
  }
  expect(mock.withUser).not.toHaveBeenCalled();
});

it.each([7, 30, 90])("lưu %d ngày, giữ thời điểm xác nhận đầu tiên và tính lại hạn bản ghi cũ", async (retentionDays) => {
  const response = await POST(request({ retentionDays }));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ ok: true, retentionDays, consentAt });
  expect(mock.one).toHaveBeenCalledWith(
    expect.stringContaining("coalesce(public.profile.recording_consent_at, excluded.recording_consent_at)"),
    ["user-id", retentionDays],
  );
  expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("make_interval(days => $2)"), ["user-id", retentionDays]);
  expect(mock.query.mock.calls[0][0]).toContain("(audio_expires_at is null or audio_expires_at > now())");
});

it("0 ngày không đổi hạn của bản ghi đã có", async () => {
  expect((await POST(request({ retentionDays: 0 }))).status).toBe(200);
  expect(mock.query).not.toHaveBeenCalled();
});

it("bỏ qua userId do client gửi", async () => {
  await POST(request({ retentionDays: 7, userId: "victim" }));
  expect(mock.withUser).toHaveBeenCalledWith(user, expect.any(Function));
  expect(JSON.stringify([mock.one.mock.calls, mock.query.mock.calls])).not.toContain("victim");
});

it("ẩn lỗi DB", async () => {
  mock.withUser.mockRejectedValue(new Error("secret"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("secret");
});
