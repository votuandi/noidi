import { beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), query: vi.fn(), readObjectBytes: vi.fn() }));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("../../../../lib/db", () => ({ withUser: mock.withUser }));
vi.mock("../../../../lib/storage/objects", () => ({ readObjectBytes: mock.readObjectBytes }));
import { GET } from "./route";

const user = { id: "user-id", email: "a@test.local" };
beforeEach(() => {
  vi.resetAllMocks();
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_user, fn) => fn({ query: mock.query }));
  mock.query.mockImplementation(async (sql: string) =>
    sql.includes("public.speech_attempt ") ? [{ audio_path: "user-id/a.wav", created_at: "2026-12-01T00:00:00.000Z" }] : []);
});

it("yêu cầu đăng nhập", async () => {
  mock.getCurrentUser.mockResolvedValue(null);
  expect((await GET()).status).toBe(401);
});

it("trả ZIP có data.json và bản ghi", async () => {
  mock.readObjectBytes.mockResolvedValue(new Uint8Array([1, 2, 3]));
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/zip");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="noidi-data-\d{4}-\d{2}-\d{2}\.zip"$/);
  const body = Buffer.from(await response.arrayBuffer());
  expect(body.readUInt32LE(0)).toBe(0x04034b50);
  expect(body.includes("data.json")).toBe(true);
  expect(body.includes("recordings/a.wav")).toBe(true);
});

it("thiếu file trên kho không gây 500", async () => {
  mock.readObjectBytes.mockResolvedValue(null);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(Buffer.from(await response.arrayBuffer()).includes("recordings/a.wav")).toBe(false);
});

it("trả luồng: chưa đọc bản ghi nào trước khi người nhận đọc body", async () => {
  mock.readObjectBytes.mockResolvedValue(new Uint8Array([1]));
  const response = await GET();
  expect(response.headers.has("content-length")).toBe(false);
  expect(mock.readObjectBytes).not.toHaveBeenCalled();
  await response.arrayBuffer();
  expect(mock.readObjectBytes).toHaveBeenCalledOnce();
});

it("ẩn lỗi DB", async () => {
  mock.withUser.mockRejectedValue(new Error("secret"));
  const response = await GET();
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("secret");
});
