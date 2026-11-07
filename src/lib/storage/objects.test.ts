import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteObject, isValidObjectPath, lessonMediaUrl, objectResponse, putObject } from "./objects";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "noidi-storage-"));
  vi.stubEnv("STORAGE_DIR", dir);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("đường dẫn object", () => {
  it.each(["a/v1/audio.m4a", "a/v1/lesson.json", "slug/v2/video.mp4"])("nhận %s trong lessons", (p) => expect(isValidObjectPath("lessons", p)).toBe(true));
  it.each(["../x.m4a", "a/../b.m4a", "a//b.m4a", "/a.m4a", ".hidden/a.m4a", "a/.a.m4a", "a/b.wav", "a/b.exe", "a\\b.m4a", "a/b c.m4a"])("từ chối %s trong lessons", (p) => expect(isValidObjectPath("lessons", p)).toBe(false));
  it("recordings chỉ nhận wav", () => {
    expect(isValidObjectPath("recordings", "u/a.wav")).toBe(true);
    expect(isValidObjectPath("recordings", "u/a.m4a")).toBe(false);
  });
  it("URL công khai của media bài học", () => {
    expect(lessonMediaUrl("standup-delay-b1/v1/audio.m4a")).toBe("/media/lessons/standup-delay-b1/v1/audio.m4a");
    expect(() => lessonMediaUrl("../etc/passwd")).toThrow();
  });
});

describe("đọc ghi kho local", () => {
  it("ghi, phục vụ cả file và Range, rồi xóa", async () => {
    await putObject("lessons", "s/v1/audio.m4a", new TextEncoder().encode("0123456789"));
    expect(await readFile(path.join(dir, "lessons/s/v1/audio.m4a"), "utf8")).toBe("0123456789");
    const full = await objectResponse("lessons", "s/v1/audio.m4a", null, "public");
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("audio/mp4");
    expect(await full.text()).toBe("0123456789");
    const part = await objectResponse("lessons", "s/v1/audio.m4a", "bytes=2-4", "public");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await part.text()).toBe("234");
    expect((await objectResponse("lessons", "s/v1/audio.m4a", "bytes=20-", "public")).status).toBe(416);
    await deleteObject("lessons", "s/v1/audio.m4a");
    expect((await objectResponse("lessons", "s/v1/audio.m4a", null, "public")).status).toBe(404);
  });
  it("không ghi đè bản ghi đã có và không phục vụ đường dẫn sai", async () => {
    await putObject("recordings", "u/a.wav", new Uint8Array([1]));
    await expect(putObject("recordings", "u/a.wav", new Uint8Array([2]))).rejects.toMatchObject({ code: "EEXIST" });
    expect((await objectResponse("lessons", "../recordings/u/a.wav", null, "public")).status).toBe(404);
  });
});
