import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../../../lib/db", () => ({ getPool: () => ({ query: mock.query }) }));
import { GET } from "./route";

const request = () => new Request("http://localhost:8050/api/health");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_APP_RELEASE", "noidi@0.1.0+abc1234");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("200 kèm env và release khi DB trả lời", async () => {
  mock.query.mockResolvedValue({ rows: [{ "?column?": 1 }] });
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ ok: true, db: "ok", env: "production", release: "noidi@0.1.0+abc1234" });
  expect(mock.query).toHaveBeenCalledWith("select 1");
});

it("503 khi DB lỗi, không lộ thông báo lỗi hay chuỗi kết nối", async () => {
  const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const err = Object.assign(
    new Error("password authentication failed for postgres://user:supersecret@prod.db/noidi"),
    { code: "28P01" },
  );
  mock.query.mockRejectedValue(err);
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const text = await response.text();
  expect(JSON.parse(text)).toEqual({ ok: false, db: "error", env: "production", release: "noidi@0.1.0+abc1234" });
  for (const secret of ["supersecret", "password", "prod.db"]) expect(text).not.toContain(secret);
  expect(errSpy).toHaveBeenCalledWith("health_db_error", { code: "28P01" });
  const logged = JSON.stringify(errSpy.mock.calls);
  for (const secret of ["supersecret", "password", "prod.db"]) expect(logged).not.toContain(secret);
});

it("env và release rỗng trả null", async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_ENV", "");
  vi.stubEnv("NEXT_PUBLIC_APP_RELEASE", " ");
  mock.query.mockResolvedValue({ rows: [] });
  expect(await (await GET(request())).json()).toEqual({ ok: true, db: "ok", env: null, release: null });
});
