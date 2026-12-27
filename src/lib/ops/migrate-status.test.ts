import { expect, it, vi } from "vitest";
import { listMigrationStatus, redact } from "../../../db/scripts/lib.mjs";

const FILES = ["20260101000000_first.sql", "20260102000000_second.sql"];

/** Client giả: `versions` là null khi bảng meta.schema_migration chưa có. */
function fakeClient(versions: string[] | null) {
  return {
    query: vi.fn(async (sql: string) => {
      if (sql.includes("to_regclass")) return { rows: [{ reg: versions ? "meta.schema_migration" : null }] };
      return { rows: (versions ?? []).map((version) => ({ version })) };
    }),
  };
}

it("DB trống: chỉ hỏi to_regclass, không chạy DDL, mọi file chờ áp", async () => {
  const client = fakeClient(null);
  expect(await listMigrationStatus(client, FILES)).toEqual({ applied: [], pending: FILES, unknown: [] });
  expect(client.query).toHaveBeenCalledTimes(1);
  expect(client.query.mock.calls[0][0]).toMatch(/^select to_regclass/);
});

it("DB đã áp một phần: tách đúng đã áp và chờ áp", async () => {
  const client = fakeClient(["20260101000000"]);
  expect(await listMigrationStatus(client, FILES)).toEqual({ applied: [FILES[0]], pending: [FILES[1]], unknown: [] });
  for (const [sql] of client.query.mock.calls) expect(sql).toMatch(/^select /);
});

it("DB mới nhất: không còn file chờ áp", async () => {
  expect(await listMigrationStatus(fakeClient(["20260101000000", "20260102000000"]), FILES)).toEqual({
    applied: FILES,
    pending: [],
    unknown: [],
  });
});

it("DB có migration không tồn tại ở nhánh hiện tại: báo trong unknown", async () => {
  expect(await listMigrationStatus(fakeClient(["20260101000000", "20260103000000"]), FILES)).toEqual({
    applied: [FILES[0]],
    pending: [FILES[1]],
    unknown: ["20260103000000"],
  });
});

it("redact che mật khẩu ở cả userinfo lẫn tham số ?password=", () => {
  const redacted = redact("postgres://noidi:topsecret@ep-demo.neon.tech/noidi?sslmode=require&password=qssecret");
  expect(redacted).not.toContain("topsecret");
  expect(redacted).not.toContain("qssecret");
  expect(redacted).toContain("ep-demo.neon.tech");
});
