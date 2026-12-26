import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  system: vi.fn(), withUser: vi.fn(), systemQuery: vi.fn(), query: vi.fn(), deleteObject: vi.fn(), listObjects: vi.fn(),
}));
vi.mock("../db", () => ({ system: mock.system, withUser: mock.withUser }));
vi.mock("../storage/objects", () => ({ deleteObject: mock.deleteObject, listObjects: mock.listObjects }));
import { deleteAllUserRecordings, deleteUserAccount } from "./account";

const user = { id: "u1" };
beforeEach(() => {
  vi.resetAllMocks();
  mock.system.mockImplementation(async (fn) => fn({ query: mock.systemQuery }));
  mock.withUser.mockImplementation(async (_user, fn) => fn({ query: mock.query }));
  mock.query.mockImplementation(async (sql: string) =>
    sql.startsWith("select") ? [{ audio_path: "u1/a.wav" }, { audio_path: "u1/b.wav" }] : [{ id: "1" }, { id: "2" }]);
  mock.listObjects.mockResolvedValue(["u1/b.wav", "u1/orphan.wav"]);
});

describe("deleteAllUserRecordings", () => {
  it("hợp nhất DB với kho file, xóa mỗi file một lần rồi chỉ bỏ các đường dẫn đã xóa", async () => {
    expect(await deleteAllUserRecordings(user)).toEqual({ deletedFiles: 3, clearedRows: 2 });
    expect(mock.listObjects).toHaveBeenCalledWith("recordings", "u1/");
    const paths = ["u1/a.wav", "u1/b.wav", "u1/orphan.wav"];
    expect(mock.deleteObject.mock.calls).toEqual(paths.map((path) => ["recordings", path]));
    expect(mock.query).toHaveBeenLastCalledWith(expect.stringContaining("audio_path = any($2::text[])"), ["u1", paths]);
  });

  it("một file lỗi thì throw và không cập nhật DB", async () => {
    mock.deleteObject.mockRejectedValueOnce(new Error("x"));
    await expect(deleteAllUserRecordings(user)).rejects.toThrow("1/3");
    expect(mock.query).toHaveBeenCalledTimes(1);
  });
});

describe("deleteUserAccount", () => {
  it("xóa mọi file trước rồi xóa auth.users đúng người", async () => {
    expect(await deleteUserAccount(user)).toEqual({ deletedFiles: 3 });
    expect(mock.systemQuery.mock.calls).toEqual([["delete from auth.users where id = $1", ["u1"]]]);
    expect(mock.deleteObject.mock.invocationCallOrder.at(-1)!).toBeLessThan(mock.systemQuery.mock.invocationCallOrder[0]);
  });

  it.each([["xóa file", "deleteObject"], ["liệt kê kho", "listObjects"]] as const)(
    "lỗi khi %s thì chưa xóa tài khoản",
    async (_label, key) => {
      mock[key].mockRejectedValueOnce(new Error("x"));
      await expect(deleteUserAccount(user)).rejects.toThrow();
      expect(mock.system).not.toHaveBeenCalled();
    },
  );
});
