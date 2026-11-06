import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ requireAdmin: vi.fn(), revalidatePath: vi.fn(), createClient: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mock.requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: mock.createClient }));
import { adminCopy } from "../../../../content/admin";
import { archiveLesson, publishLesson, saveReview } from "./actions";

const idle = { status: "idle" } as const;
const id = "12345678-1234-1234-1234-123456789abc";
const actions = [saveReview, publishLesson, archiveLesson];
function form(extra: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ lessonId: id, version: "1", slug: "standup-delay-b1", source: "original-tts", license: "owned", ...extra })) data.set(key, value);
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  mock.requireAdmin.mockResolvedValue({ email: "admin@example.com" });
  mock.createClient.mockResolvedValue({ rpc: mock.rpc });
  mock.rpc.mockResolvedValue({ error: null });
});

it("kiểm admin trước validation và RPC, giữ nguyên redirect", async () => {
  mock.requireAdmin.mockRejectedValue(new Error("redirect"));
  for (const action of actions) await expect(action(idle, form({ lessonId: "bad" }))).rejects.toThrow("redirect");
  expect(mock.createClient).not.toHaveBeenCalled();
  expect(mock.rpc).not.toHaveBeenCalled();
});

it("dùng đường dẫn an toàn khi slug sai", async () => {
  for (const action of actions) {
    await action(idle, form());
    expect(mock.requireAdmin).toHaveBeenLastCalledWith("/admin/lessons/system/standup-delay-b1");
    await action(idle, form({ slug: "../bad" }));
    expect(mock.requireAdmin).toHaveBeenLastCalledWith("/admin/lessons");
  }
});

it("không gọi RPC khi id, phiên bản, nguồn hoặc giấy phép sai", async () => {
  const invalid = { status: "error", error: adminCopy.review.errors.invalid };
  for (const action of actions) expect(await action(idle, form({ lessonId: "bad" }))).toEqual(invalid);
  for (const action of [saveReview, publishLesson]) {
    for (const version of ["0", "1.5", "bad", ""]) expect(await action(idle, form({ version }))).toEqual(invalid);
  }
  expect(await saveReview(idle, form({ license: "mit" }))).toEqual(invalid);
  expect(await saveReview(idle, form({ source: "youtube" }))).toEqual(invalid);
  expect(mock.createClient).not.toHaveBeenCalled();
  expect(mock.rpc).not.toHaveBeenCalled();
});

it("gửi đủ sáu checkbox, trường rỗng và không lấy người làm từ form", async () => {
  await saveReview(idle, form({ source: "", listened: "on", timing: "on", email: "forged@example.com" }));
  expect(mock.rpc).toHaveBeenCalledWith("save_lesson_review", {
    p_lesson_id: id, p_version: 1, p_source: "", p_license: "owned",
    p_items: { listened: true, timing: true, translation: false, tests: false, source_license: false, no_internal: false },
  });
});

it("ánh xạ lỗi RPC và không revalidate khi thất bại", async () => {
  mock.rpc.mockResolvedValue({ error: { code: "P0001", message: "checklist_incomplete" } });
  for (const action of actions) expect(await action(idle, form())).toEqual({ status: "error", error: adminCopy.review.errors.checklist_incomplete });
  expect(mock.revalidatePath).not.toHaveBeenCalled();
});

it("thành công làm mới toàn bộ layout admin", async () => {
  for (const action of actions) {
    expect(await action(idle, form())).toEqual({ status: "saved" });
    expect(mock.revalidatePath).toHaveBeenLastCalledWith("/admin", "layout");
  }
  expect(mock.rpc).toHaveBeenCalledWith("publish_lesson", { p_lesson_id: id, p_version: 1 });
  expect(mock.rpc).toHaveBeenCalledWith("archive_lesson", { p_lesson_id: id });
  expect(mock.revalidatePath).toHaveBeenCalledTimes(3);
});

it("exception không mong đợi trả thông báo chung", async () => {
  mock.createClient.mockRejectedValue(new Error("offline"));
  for (const action of actions) expect(await action(idle, form())).toEqual({ status: "error", error: adminCopy.review.errors.unknown });
  expect(mock.revalidatePath).not.toHaveBeenCalled();
});
