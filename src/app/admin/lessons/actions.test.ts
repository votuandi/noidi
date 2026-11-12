import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ requireAdmin: vi.fn(), refresh: vi.fn(), redirect: vi.fn(),
  readLesson: vi.fn(), runPipeline: vi.fn(), startScriptRun: vi.fn(), getPipelineOptions: vi.fn(), startAudioRun: vi.fn(), startAnnotateRun: vi.fn(), startTestsRun: vi.fn(), uploadLessonDraft: vi.fn(), getVoiceOptions: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mock.requireAdmin }));
vi.mock("next/cache", () => ({ refresh: mock.refresh }));
vi.mock("next/navigation", () => ({ redirect: mock.redirect }));
vi.mock("../../../features/admin/pipeline/run", async (original) => ({ ...await original<object>(), runPipeline: mock.runPipeline, getPipelineOptions: mock.getPipelineOptions, getVoiceOptions: mock.getVoiceOptions }));
vi.mock("../../../features/admin/content-dir", async (original) => ({ ...await original<object>(), readLesson: mock.readLesson }));
vi.mock("../../../features/admin/pipeline/runs", () => ({ startScriptRun: mock.startScriptRun, startAudioRun: mock.startAudioRun, startAnnotateRun: mock.startAnnotateRun, startTestsRun: mock.startTestsRun }));
vi.mock("../../../features/admin/publish", () => ({ uploadLessonDraft: mock.uploadLessonDraft }));
import { uploadDraft, startTests, saveTests, startAnnotate, saveAnnotations, approveAnnotations, approveAudio, approveScript, previewVoice, saveBrief, saveScript, startAudio, startScript } from "./actions";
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
  mock.startAudioRun.mockResolvedValue({ ok: true });
  mock.readLesson.mockResolvedValue({ kind: "ok", data: { script: "approved" } });
  mock.getVoiceOptions.mockResolvedValue({ ok: true, providers: [{ name: "fake", hasKey: true }],
    voices: { "en-IN": [{ id: "en-IN-NeerjaNeural" }] }, defaults: { pauseRange: [100, 2000], rates: [-5, 0, 5] } });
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

const preview = { slug: "lesson", speaker: "A", voice: "en-IN-NeerjaNeural", provider: "fake", ratePct: 0 };
function audioForm(extra: Record<string, string> = {}) {
  const data = form({ provider: "fake", "voice:A": "en-IN-NeerjaNeural", turnPauseMs: "400", ratePct: "0", ...extra });
  data.append("speakerIds", "A"); return data;
}
it("audio xác thực trước mọi việc và chặn khi cờ tắt hoặc slug sai", async () => {
  mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
  await expect(startAudio(idle, audioForm())).rejects.toThrow("redirect");
  mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
  await expect(previewVoice(preview)).rejects.toThrow("redirect");
  mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
  await expect(approveAudio(idle, audioForm())).rejects.toThrow("redirect");
  expect(mock.getVoiceOptions).not.toHaveBeenCalled();
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "");
  for (const action of [startAudio, approveAudio]) expect(await action(idle, audioForm())).toMatchObject({ error: "Chỉ chạy được ở máy local." });
  expect(await previewVoice(preview)).toMatchObject({ ok: false, error: "Chỉ chạy được ở máy local." });
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "1");
  for (const action of [startAudio, approveAudio]) expect(await action(idle, audioForm({ slug: "../x" }))).toMatchObject({ status: "error" });
  expect(await previewVoice({ ...preview, slug: "../x" })).toMatchObject({ ok: false });
  expect(mock.startAudioRun).not.toHaveBeenCalled(); expect(mock.runPipeline).not.toHaveBeenCalled();
});
it("audio từ chối provider/giọng lạ, người nói trùng, khoảng nghỉ và tốc độ sai", async () => {
  const invalids: Record<string, string>[] = [{ provider: "unknown" }, { "voice:A": "en-IN-UnknownNeural" }, { turnPauseMs: "50" }, { ratePct: "7" }];
  for (const invalid of invalids) {
    expect(await startAudio(idle, audioForm(invalid))).toMatchObject({ status: "error" });
  }
  const duplicate = audioForm(); duplicate.append("speakerIds", "A");
  expect(await startAudio(idle, duplicate)).toMatchObject({ status: "error" });
  expect(mock.startAudioRun).not.toHaveBeenCalled();
  mock.readLesson.mockResolvedValueOnce({ kind: "ok", data: { script: "modified" } });
  expect(await startAudio(idle, audioForm())).toMatchObject({ error: "Duyệt kịch bản trước khi tạo audio." });
  expect(mock.startAudioRun).not.toHaveBeenCalled();
  await startAudio(idle, audioForm());
  expect(mock.startAudioRun).toHaveBeenCalledWith(expect.any(String), "lesson", {
    provider: "fake", voices: { A: "en-IN-NeerjaNeural" }, turnPauseMs: 400, ratePct: 0, force: false });
});
it("preview kiểm file trả về và approve cần ba checkbox, người duyệt lấy từ phiên", async () => {
  mock.runPipeline.mockResolvedValueOnce({ ok: true, file: "../secret" });
  expect(await previewVoice(preview)).toMatchObject({ ok: false });
  mock.runPipeline.mockResolvedValueOnce({ ok: true, file: "preview-0123456789abcdef.wav" });
  expect(await previewVoice(preview)).toEqual({ ok: true, url: "/admin/lessons/lesson/audio/file/preview-0123456789abcdef.wav" });
  expect(await approveAudio(idle, audioForm())).toMatchObject({ error: "Đánh dấu đủ 3 mục kiểm tra nghe trước khi duyệt." });
  await approveAudio(idle, audioForm({ check0: "1", check1: "1", check2: "1", by: "forged", reason: "đã nghe" }));
  expect(mock.runPipeline.mock.calls.at(-1)?.[0]).toEqual(expect.arrayContaining(["audio-approve", "lesson", "--json", "--by", "admin@example.com", "--accept-warnings", "đã nghe"]));
});

it("chú thích kiểm admin và cờ local trước khi gọi pipeline", async () => {
  for (const action of [startAnnotate, saveAnnotations, approveAnnotations]) {
    mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
    await expect(action(idle, form())).rejects.toThrow("redirect");
  }
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "0");
  for (const action of [startAnnotate, saveAnnotations, approveAnnotations]) expect(await action(idle, form())).toMatchObject({ error: "Chỉ chạy được ở máy local." });
  expect(mock.runPipeline).not.toHaveBeenCalled(); expect(mock.startAnnotateRun).not.toHaveBeenCalled();
});
it("chú thích yêu cầu audio đã duyệt và kiểm model/provider", async () => {
  expect(await startAnnotate(idle, form())).toMatchObject({ error: "Duyệt audio trước khi tạo chú thích." });
  expect(await startAnnotate(idle, form({ model: "--bad" }))).toMatchObject({ status: "error" });
  expect(await startAnnotate(idle, form({ provider: "unknown" }))).toMatchObject({ status: "error" });
  expect(mock.startAnnotateRun).not.toHaveBeenCalled();
  mock.readLesson.mockResolvedValueOnce({ kind: "ok", data: { audio: "approved" } });
  mock.startAnnotateRun.mockResolvedValueOnce({ ok: true });
  await startAnnotate(idle, form({ overwrite: "1" }));
  expect(mock.startAnnotateRun).toHaveBeenCalledWith(expect.any(String), "lesson", { provider: "gemini", model: "gemini-3.5-flash", effort: "medium", overwriteManual: true });
});
it("lưu chú thích dựng JSON và checkbox vắng là false", async () => {
  const data = form({ "vi:s1": "Chào", "wordCount:s1": "1", "ipa:s1:0": "haɪ", "weak:s1:0": "1" });
  data.append("segmentIds", "s1");
  for (const [key, value] of Object.entries({ vocabTerm: "Hi", vocabIpa: "haɪ", vocabVi: "Chào", vocabSegment: "s1" })) data.append(key, value);
  expect(await saveAnnotations(idle, data)).toEqual({ status: "saved" });
  expect(mock.runPipeline).toHaveBeenCalledWith(expect.arrayContaining(["annotate-save", "--json"]), { segments: [{ id: "s1", vi: "Chào", words: [{ ipa: "haɪ", weak: true, linkNext: false, confirmed: false }] }], vocab: [{ term: "Hi", ipa: "haɪ", vi: "Chào", segmentId: "s1" }] });
  for (const count of ["0", "201", "1.5", "NaN"]) { data.set("wordCount:s1", count); expect(await saveAnnotations(idle, data)).toMatchObject({ error: "Dữ liệu chú thích không hợp lệ." }); }
});
it("duyệt chú thích cần ba mục và giữ issues từ CLI", async () => {
  expect(await approveAnnotations(idle, form())).toMatchObject({ error: "Đánh dấu đủ 3 mục kiểm tra trước khi duyệt." });
  const issues = [{ message: "Thiếu IPA" }]; mock.runPipeline.mockResolvedValueOnce({ ok: false, error: "Còn vấn đề", issues });
  expect(await approveAnnotations(idle, form({ check0: "1", check1: "1", check2: "1" }))).toMatchObject({ issues });
  expect(mock.runPipeline.mock.calls.at(-1)?.[0]).toEqual(expect.arrayContaining(["annotate-approve", "--by", "admin@example.com"]));
});

it("bài test kiểm admin, cờ và dữ liệu trước khi chạy", async () => {
  for (const action of [startTests, saveTests]) {
    mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
    await expect(action(idle, form())).rejects.toThrow("redirect");
  }
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "0");
  for (const action of [startTests, saveTests]) expect(await action(idle, form())).toMatchObject({ status: "error" });
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "1");
  expect(await startTests(idle, form({ part: "unknown" }))).toMatchObject({ status: "error" });
  expect(await saveTests(idle, form({ payload: "{" }))).toMatchObject({ error: "Dữ liệu bài test không hợp lệ." });
  expect(await saveTests(idle, form({ payload: "x".repeat(102401) }))).toMatchObject({ status: "error" });
  expect(mock.startTestsRun).not.toHaveBeenCalled(); expect(mock.runPipeline).not.toHaveBeenCalled();
});
it("bài test yêu cầu chú thích đã duyệt và chuyển đủ tham số", async () => {
  expect(await startTests(idle, form())).toMatchObject({ error: "Duyệt chú thích trước khi sinh bài test." });
  mock.readLesson.mockResolvedValueOnce({ kind: "ok", data: { captions: "approved" } });
  mock.startTestsRun.mockResolvedValueOnce({ ok: true });
  expect(await startTests(idle, form({ part: "gaps", overwrite: "1" }))).toEqual({ status: "saved" });
  expect(mock.startTestsRun).toHaveBeenCalledWith(expect.any(String), "lesson", { provider: "gemini", model: "gemini-3.5-flash", effort: "medium", part: "gaps", overwriteManual: true });
  expect(await saveTests(idle, form({ payload: JSON.stringify({ shadow: [] }) }))).toEqual({ status: "saved" });
  expect(mock.runPipeline).toHaveBeenCalledWith(expect.arrayContaining(["tests-save", "--input", "-", "--json"]), { shadow: [] });
});

it("đưa lên bản nháp kiểm admin và cờ trước khi chạy CLI", async () => {
  mock.requireAdmin.mockRejectedValueOnce(new Error("redirect"));
  await expect(uploadDraft(idle, form())).rejects.toThrow("redirect");
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "0");
  expect(await uploadDraft(idle, form())).toMatchObject({ status: "error" });
  expect(mock.runPipeline).not.toHaveBeenCalled(); expect(mock.uploadLessonDraft).not.toHaveBeenCalled();
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", "1");
  mock.runPipeline.mockResolvedValueOnce({ ok: false, error: "Bài test còn 1 lỗi.", issues: [{ message: "x" }] });
  expect(await uploadDraft(idle, form())).toMatchObject({ status: "error", error: "Bài test còn 1 lỗi.", issues: [{ message: "x" }] });
  expect(mock.uploadLessonDraft).not.toHaveBeenCalled();
});
