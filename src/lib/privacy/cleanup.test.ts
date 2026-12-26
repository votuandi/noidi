import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ system: vi.fn(), one: vi.fn(), query: vi.fn(), deleteObject: vi.fn() }));
vi.mock("../db", () => ({ system: mock.system }));
vi.mock("../storage/objects", () => ({ deleteObject: mock.deleteObject }));
import { cleanupExpiredRecordings } from "./cleanup";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${i}`, audio_path: `user-${i}/a.wav` }));
let expired: ReturnType<typeof rows>;

beforeEach(() => {
  vi.resetAllMocks();
  mock.system.mockImplementation(async (fn) => fn({ one: mock.one, query: mock.query }));
  mock.one.mockResolvedValue({ id: "run-1" });
  mock.query.mockImplementation(async (sql: string, values?: unknown[]) => {
    if (sql.startsWith("select")) return expired;
    if (sql.startsWith("update public.speech_attempt")) return (values![0] as string[]).map((id) => ({ id }));
    return [];
  });
});

const finishValues = () =>
  mock.query.mock.calls.find(([sql]) => sql.startsWith("update public.recording_cleanup_run"))?.[1];
const clearedIds = () =>
  mock.query.mock.calls.find(([sql]) => sql.startsWith("update public.speech_attempt"))?.[1][0];

describe("cleanupExpiredRecordings", () => {
  it("chỉ chọn bản ghi quá hạn, xóa file rồi bỏ đường dẫn và ghi nhật ký ok", async () => {
    expired = rows(12);
    expect(await cleanupExpiredRecordings()).toEqual({ ok: true, runId: "run-1", deletedFiles: 12, clearedRows: 12, errors: [] });
    expect(mock.query.mock.calls[0][0]).toBe("delete from auth.email_tokens where created_at < now() - interval '1 day'");
    expect(mock.query.mock.calls[1][0]).toContain("audio_expires_at <= now()");
    expect(mock.deleteObject).toHaveBeenCalledTimes(12);
    expect(mock.deleteObject).toHaveBeenCalledWith("recordings", "user-0/a.wav");
    expect(finishValues()).toEqual(["run-1", "ok", 12, 12, null]);
  });

  it("một file lỗi: vẫn xóa file khác, giữ dòng lỗi và không lộ đường dẫn trong nhật ký", async () => {
    expired = rows(3);
    mock.deleteObject.mockImplementation(async (_bucket: string, path: string) => {
      if (path.startsWith("user-1/")) {
        throw Object.assign(new Error("EACCES: permission denied, unlink '/srv/recordings/user-1/a.wav'"), { code: "EACCES" });
      }
    });
    const result = await cleanupExpiredRecordings();
    expect(result).toMatchObject({ ok: false, deletedFiles: 2, clearedRows: 2 });
    expect(clearedIds()).toEqual(["id-0", "id-2"]);
    expect(finishValues()).toEqual(["run-1", "error", 2, 2, "Không xóa được 1 file (EACCES)"]);
    expect(JSON.stringify(result)).not.toContain("user-1");
  });

  it("dọn mã đăng nhập lỗi: vẫn xóa bản ghi và báo error", async () => {
    expired = rows(1);
    const base = mock.query.getMockImplementation()!;
    mock.query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.startsWith("delete from auth.email_tokens")) throw Object.assign(new Error("x"), { code: "55P03" });
      return base(sql, values);
    });
    expect(await cleanupExpiredRecordings()).toMatchObject({
      ok: false, deletedFiles: 1, clearedRows: 1, errors: ["Không dọn được mã đăng nhập cũ (55P03)"],
    });
  });

  it("không có gì để xóa thì vẫn ghi nhật ký ok", async () => {
    expired = [];
    expect(await cleanupExpiredRecordings()).toMatchObject({ ok: true, deletedFiles: 0, clearedRows: 0 });
    expect(clearedIds()).toBeUndefined();
    expect(finishValues()).toEqual(["run-1", "ok", 0, 0, null]);
  });

  it("lỗi DB giữa chừng: đánh dấu error rồi ném lại", async () => {
    mock.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith("select")) throw Object.assign(new Error("secret"), { code: "57014" });
      return [];
    });
    await expect(cleanupExpiredRecordings()).rejects.toThrow();
    expect(finishValues()).toEqual(["run-1", "error", 0, 0, "Lỗi cơ sở dữ liệu (57014)"]);
  });
});
