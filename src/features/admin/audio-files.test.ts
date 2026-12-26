import path from "node:path";
import { expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
const auth = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);
import { parseRange, resolveAudioFile } from "./audio-files";
import { GET } from "../../app/admin/lessons/[slug]/audio/file/[name]/route";

it("chỉ ánh xạ các tên được phép", () => {
  for (const name of ["../script.json", "audio.json", "preview-XYZ.wav", "preview-0123456789abcde.wav", "..%2Fscript.json", "..\\script.json"]) {
    expect(resolveAudioFile("root", "lesson", name)).toBeNull();
  }
  expect(resolveAudioFile("root", "A..b", "audio.m4a")).toBeNull();
  expect(resolveAudioFile("root", "lesson", "audio.m4a")).toEqual({ file: path.join("root", "lesson", "audio/audio.m4a"), type: "audio/mp4" });
  expect(resolveAudioFile("root", "lesson", "video.mp4")).toEqual({ file: path.join("root", "lesson", "audio/video.mp4"), type: "video/mp4" });
  expect(resolveAudioFile("root", "lesson", "preview-0123456789abcdef.wav")?.file).toBe(path.join("root", "lesson", ".pipeline/previews/0123456789abcdef.wav"));
});
it("đọc đúng Range đơn, kể cả byte đầu và suffix", () => {
  expect(parseRange(null, 10)).toBeNull();
  expect(parseRange("bytes=0-0", 10)).toEqual({ start: 0, end: 0 });
  expect(parseRange("bytes=2-5", 10)).toEqual({ start: 2, end: 5 });
  expect(parseRange("bytes=5-", 10)).toEqual({ start: 5, end: 9 });
  expect(parseRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
  expect(parseRange("bytes=-20", 10)).toEqual({ start: 0, end: 9 });
  for (const header of ["", "bytes=-", "bytes=-0", "bytes=5-1", "bytes=0-1,4-5", "bytes=10-", "bytes=0-10", "bytes=a-b", "bytes=9007199254740992-"]) {
    expect(parseRange(header, 10)).toBe("invalid");
  }
  expect(parseRange("bytes=0-0", 0)).toBe("invalid");
});
it("handler trả 404 khi cổng admin từ chối; admin nhận file hoặc Range", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "noidi-audio-"));
  vi.stubEnv("NOIDI_CONTENT_DIR", root);
  const context = { params: Promise.resolve({ slug: "lesson", name: "audio.m4a" }) };
  try {
    await mkdir(path.join(root, "lesson/audio"), { recursive: true });
    await writeFile(path.join(root, "lesson/audio/audio.m4a"), Buffer.from("0123456789"));
    auth.getCurrentUser.mockResolvedValueOnce(null);
    expect((await GET(new Request("http://localhost"), context)).status).toBe(404);
    auth.getCurrentUser.mockResolvedValueOnce({ id: "u1", email: "learner@example.com", isAdmin: false });
    expect((await GET(new Request("http://localhost"), context)).status).toBe(404);
    auth.getCurrentUser.mockResolvedValue({ id: "u2", email: "admin@example.com", isAdmin: true });
    const full = await GET(new Request("http://localhost"), context);
    expect(full.status).toBe(200); expect(await full.text()).toBe("0123456789");
    expect(full.headers.get("cache-control")).toBe("private, no-store");
    const partial = await GET(new Request("http://localhost", { headers: { Range: "bytes=0-0" } }), context);
    expect(partial.status).toBe(206); expect(await partial.text()).toBe("0");
    expect(partial.headers.get("content-range")).toBe("bytes 0-0/10");
    const invalid = await GET(new Request("http://localhost", { headers: { Range: "bytes=50-" } }), context);
    expect(invalid.status).toBe(416); expect(invalid.headers.get("content-range")).toBe("bytes */10");
  } finally { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }); }
});
