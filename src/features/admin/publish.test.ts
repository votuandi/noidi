import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ system: vi.fn(), query: vi.fn(), one: vi.fn(), putObject: vi.fn(), validate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@noidi/lesson-schema", () => ({ validateLesson: mock.validate }));
vi.mock("@/lib/db", async () => ({ system: mock.system, pgError: (await import("../../lib/db/pool")).pgError }));
vi.mock("@/lib/storage/objects", async () => ({ ...await import("../../lib/storage/objects"), putObject: mock.putObject }));
import { uploadLessonDraft } from "./publish";

const actor = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "admin@example.com" };
const lesson = { id: "standup-delay-b1", media: { audio: "audio.m4a" } };
const audio = new Uint8Array([1, 2, 3]);
beforeEach(() => {
  vi.resetAllMocks();
  mock.validate.mockReturnValue({ ok: true });
  mock.system.mockImplementation(async (fn) => fn({ query: mock.query, one: mock.one }));
  mock.one.mockResolvedValue({ version: 2 });
  mock.query.mockResolvedValue([]);
  mock.putObject.mockResolvedValue(undefined);
});

it("gói sai schema hoặc sai slug không ghi file", async () => {
  mock.validate.mockReturnValue({ ok: false });
  expect(await uploadLessonDraft("standup-delay-b1", lesson, audio, actor)).toEqual({ ok: false, error: "Gói bài không đạt JSON Schema." });
  mock.validate.mockReturnValue({ ok: true });
  expect(await uploadLessonDraft("other", lesson, audio, actor)).toMatchObject({ ok: false });
  expect(await uploadLessonDraft("standup-delay-b1", lesson, new Uint8Array(), actor)).toEqual({ ok: false, error: "File audio không hợp lệ." });
  expect(mock.putObject).not.toHaveBeenCalled();
});
it("ghi audio theo phiên bản mới rồi gọi ingest", async () => {
  expect(await uploadLessonDraft("standup-delay-b1", lesson, audio, actor)).toEqual({ ok: true, version: 3 });
  expect(mock.putObject).toHaveBeenCalledWith("lessons", "standup-delay-b1/v3/audio.m4a", audio, { overwrite: true });
  const call = mock.query.mock.calls.at(-1)!;
  expect(call[0]).toContain("ingest_lesson_draft");
  expect(call[1]).toEqual([JSON.stringify(lesson), JSON.stringify({ audio: "standup-delay-b1/v3/audio.m4a", video: null }), 3, actor.id, actor.email]);
});
it("stale_version trả thông điệp tiếng Việt", async () => {
  mock.query.mockResolvedValueOnce([]).mockRejectedValueOnce(Object.assign(new Error("stale_version"), { code: "P0001" }));
  expect(await uploadLessonDraft("standup-delay-b1", lesson, audio, actor)).toEqual({ ok: false, error: "Bài vừa được đưa lên ở nơi khác. Tải lại trang rồi thử lại." });
});
it("upload video.mp4 khi media.video được khai báo và từ chối khi thiếu bytes", async () => {
  const videoLesson = { id: "standup-delay-b1", media: { audio: "audio.m4a", video: "video.mp4" } };
  const videoBytes = new Uint8Array([4, 5, 6]);
  expect(await uploadLessonDraft("standup-delay-b1", videoLesson, audio, actor)).toEqual({ ok: false, error: "File video không hợp lệ." });
  expect(await uploadLessonDraft("standup-delay-b1", videoLesson, audio, actor, new Uint8Array())).toEqual({ ok: false, error: "File video không hợp lệ." });
  expect(mock.putObject).not.toHaveBeenCalled();

  expect(await uploadLessonDraft("standup-delay-b1", videoLesson, audio, actor, videoBytes)).toEqual({ ok: true, version: 3 });
  expect(mock.putObject).toHaveBeenCalledWith("lessons", "standup-delay-b1/v3/audio.m4a", audio, { overwrite: true });
  expect(mock.putObject).toHaveBeenCalledWith("lessons", "standup-delay-b1/v3/video.mp4", videoBytes, { overwrite: true });
  const call = mock.query.mock.calls.at(-1)!;
  expect(call[1]).toEqual([
    JSON.stringify(videoLesson),
    JSON.stringify({ audio: "standup-delay-b1/v3/audio.m4a", video: "standup-delay-b1/v3/video.mp4" }),
    3,
    actor.id,
    actor.email,
  ]);
});
