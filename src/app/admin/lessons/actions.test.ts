import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ requireAdmin: vi.fn(), refresh: vi.fn(), redirect: vi.fn(),
  runPipeline: vi.fn(), startScriptRun: vi.fn(), getPipelineOptions: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mock.requireAdmin }));
vi.mock("next/cache", () => ({ refresh: mock.refresh }));
vi.mock("next/navigation", () => ({ redirect: mock.redirect }));
vi.mock("../../../features/admin/pipeline/run", async (original) => ({ ...await original<object>(), runPipeline: mock.runPipeline, getPipelineOptions: mock.getPipelineOptions }));
vi.mock("../../../features/admin/pipeline/runs", () => ({ startScriptRun: mock.startScriptRun }));
import { approveScript, saveBrief, saveScript, startScript } from "./actions";
const idle = { status: "idle" } as const;
function form(extra: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ slug: "lesson", mode: "create", provider: "gemini", model: "gemini-3.5-flash", effort: "medium", ...extra })) data.set(key, value);
  return data;
}
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("NOIDI_ADMIN_PIPELINE", "1");
  mock.requireAdmin.mockResolvedValue({ email: "admin@example.com" });
  mock.runPipeline.mockResolvedValue({ ok: true }); mock.startScriptRun.mockResolvedValue({ ok: true });
  mock.getPipelineOptions.mockResolvedValue({ ok: true, providers: [{ name: "gemini", hasKey: true }] });
});
it("kiểm admin ngay trong mỗi action", async () => {
  mock.requireAdmin.mockRejectedValue(new Error("redirect"));
  for (const action of [saveBrief, saveScript, startScript, approveScript]) await expect(action(idle, form())).rejects.toThrow("redirect");
  expect(mock.runPipeline).not.toHaveBeenCalled(); expect(mock.startScriptRun).not.toHaveBeenCalled();
});
it("cờ tắt và slug sai không gọi pipeline", async () => {
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "");
  for (const action of [saveBrief, saveScript, startScript, approveScript]) expect(await action(idle, form())).toMatchObject({ status: "error" });
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "1");
  expect(await saveBrief(idle, form({ slug: "new" }))).toMatchObject({ status: "error" });
  for (const action of [saveBrief, saveScript, startScript, approveScript]) expect(await action(idle, form({ slug: "../x" }))).toMatchObject({ status: "error" });
  expect(mock.runPipeline).not.toHaveBeenCalled(); expect(mock.startScriptRun).not.toHaveBeenCalled();
});
it("model và provider hợp lệ mới chạy", async () => {
  for (const model of ["--root=x", "a b"]) expect(await startScript(idle, form({ model }))).toMatchObject({ status: "error" });
  mock.getPipelineOptions.mockResolvedValue({ ok: true, providers: [{ name: "gemini", hasKey: false }] });
  expect(await startScript(idle, form())).toMatchObject({ status: "error" });
  expect(mock.startScriptRun).not.toHaveBeenCalled();
});
it("người duyệt lấy từ phiên và tạo brief chuyển trang", async () => {
  await approveScript(idle, form({ by: "forged" }));
  expect(mock.runPipeline.mock.calls[0][0]).toEqual(expect.arrayContaining(["--by", "admin@example.com"]));
  await saveBrief(idle, form()); expect(mock.redirect).toHaveBeenCalledWith("/admin/lessons/lesson/script");
});
