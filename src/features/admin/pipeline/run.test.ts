import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock("node:child_process", () => mock);
import { runPipeline, UV_MISSING } from "./run";
beforeEach(() => vi.clearAllMocks());
function result(stdout: string, error: unknown = null) {
  mock.execFile.mockImplementation((_exe, _args, _opts, cb) => { cb(error, stdout); return { stdin: { on: vi.fn(), end: vi.fn() } }; });
}
it("đọc JSON cuối stdout và dùng argv", async () => {
  result('warning\r\n{"ok":true}\r\n');
  expect(await runPipeline(["options", "--json"])).toEqual({ ok: true });
  const [exe, args, opts] = mock.execFile.mock.calls[0];
  expect(exe).toBe("uv"); expect(Array.isArray(args)).toBe(true); expect(opts).not.toHaveProperty("shell");
});
it("không đưa stderr ra lỗi", async () => {
  result("", { code: "ENOENT" }); expect(await runPipeline([])).toEqual({ ok: false, error: UV_MISSING });
  result("garbage"); expect(await runPipeline([])).toMatchObject({ ok: false, error: expect.stringContaining("không đọc được") });
  result('{"ok":true}', { killed: true }); expect(await runPipeline([])).toMatchObject({ ok: false });
});
