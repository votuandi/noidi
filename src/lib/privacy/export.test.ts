import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ withUser: vi.fn(), query: vi.fn(), readObjectBytes: vi.fn() }));
vi.mock("../db", () => ({ withUser: mock.withUser }));
vi.mock("../storage/objects", () => ({ readObjectBytes: mock.readObjectBytes }));
import { buildUserDataExportZip, EXPORT_MAX_RECORDINGS } from "./export";

const user = { id: "u1", email: "a@test.local" };
const now = new Date("2026-12-26T18:00:00Z");
let attempts: { id: string; audio_path: string | null; created_at: string }[];

const read = async (stream: ReadableStream<Uint8Array>) => new Uint8Array(await new Response(stream).arrayBuffer());

/** Đọc lại ZIP STORE do createZip tạo. */
function unzip(bytes: Uint8Array): Map<string, Buffer> {
  const buffer = Buffer.from(bytes), files = new Map<string, Buffer>();
  for (let at = 0; buffer.readUInt32LE(at) === 0x04034b50;) {
    const size = buffer.readUInt32LE(at + 18), nameLength = buffer.readUInt16LE(at + 26), start = at + 30 + nameLength;
    files.set(buffer.subarray(at + 30, start).toString(), buffer.subarray(start, start + size));
    at = start + size;
  }
  return files;
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.withUser.mockImplementation(async (_user, fn) => fn({ query: mock.query }));
  mock.query.mockImplementation(async (sql: string) => (sql.includes("public.speech_attempt ") ? attempts : []));
  attempts = [
    { id: "1", audio_path: "u1/old.wav", created_at: "2026-12-01T00:00:00.000Z" },
    { id: "2", audio_path: null, created_at: "2026-12-02T00:00:00.000Z" },
    { id: "3", audio_path: "u1/new.wav", created_at: "2026-12-03T00:00:00.000Z" },
  ];
});

describe("buildUserDataExportZip", () => {
  it("gồm data.json và bản ghi, bỏ qua file đã mất, ngày theo giờ Việt Nam", async () => {
    mock.readObjectBytes.mockImplementation(async (_b: string, path: string) =>
      path === "u1/new.wav" ? new Uint8Array([1, 2]) : null);
    const { filename, stream } = await buildUserDataExportZip(user, now);
    const bytes = await read(stream);
    expect(filename).toBe("noidi-data-2026-12-27.zip");
    const files = unzip(bytes);
    expect([...files.keys()]).toEqual(["recordings/new.wav", "data.json"]);
    expect([...files.get("recordings/new.wav")!]).toEqual([1, 2]);
    const data = JSON.parse(files.get("data.json")!.toString());
    expect(data.account).toEqual(user);
    expect(data.recordings).toEqual({ included: 1, missing: 1, failed: 0, omittedByLimit: 0 });
    expect(data.tables.speech_attempt).toHaveLength(3);
    expect(data.tables.lesson_session_start).toEqual([]);
    expect(
      mock.query.mock.calls.some(
        ([sql]) => sql === "select * from public.lesson_session_start where user_id = $1",
      ),
    ).toBe(true);
  });

  it("một bản ghi đọc lỗi được đếm, file ZIP vẫn trọn vẹn", async () => {
    mock.readObjectBytes.mockRejectedValueOnce(new Error("HTTP 500")).mockResolvedValue(new Uint8Array([9]));
    const files = unzip(await read((await buildUserDataExportZip(user, now)).stream));
    expect([...files.keys()]).toEqual(["recordings/old.wav", "data.json"]);
    expect(JSON.parse(files.get("data.json")!.toString()).recordings).toEqual({ included: 1, missing: 0, failed: 1, omittedByLimit: 0 });
  });

  it("mọi truy vấn lọc theo user_id và không xuất ghi chú nội bộ của admin", async () => {
    await buildUserDataExportZip(user, now);
    expect(mock.query.mock.calls.length).toBeGreaterThan(10);
    for (const [sql, values] of mock.query.mock.calls) {
      expect(sql).toMatch(/where user_id = \$1$/);
      expect(values).toEqual(["u1"]);
      expect(sql).not.toMatch(/admin_note|reviewed_by/);
    }
  });

  it("giới hạn số bản ghi, ưu tiên mới nhất và ghi rõ số bị bỏ", async () => {
    attempts = Array.from({ length: EXPORT_MAX_RECORDINGS + 3 }, (_, i) => ({
      id: String(i), audio_path: `u1/r${i}.wav`, created_at: new Date(Date.UTC(2026, 0, 1, i)).toISOString(),
    }));
    mock.readObjectBytes.mockResolvedValue(new Uint8Array([1]));
    const files = unzip(await read((await buildUserDataExportZip(user, now)).stream));
    expect(files.size).toBe(EXPORT_MAX_RECORDINGS + 1);
    expect(files.has("recordings/r52.wav")).toBe(true);
    expect(files.has("recordings/r0.wav")).toBe(false);
    expect(JSON.parse(files.get("data.json")!.toString()).recordings.omittedByLimit).toBe(3);
  });

  it("dừng thêm bản ghi khi vượt 50 MB", async () => {
    mock.readObjectBytes.mockResolvedValue(new Uint8Array(30 * 1024 * 1024));
    const files = unzip(await read((await buildUserDataExportZip(user, now)).stream));
    expect([...files.keys()]).toEqual(["recordings/new.wav", "data.json"]);
  });
});
