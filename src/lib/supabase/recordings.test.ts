import { describe, expect, it, vi } from "vitest";
import type { AppSupabaseClient } from "./client";
import {
  clampSignedUrlSeconds,
  createRecordingSignedUrl,
  isOwnRecordingPath,
  recordingPath,
} from "./recordings";

const uuidA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const uuidB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function mockClient() {
  const createSignedUrl = vi.fn(async (path: string, sec: number) => ({
    data: { signedUrl: `https://x/recordings/${path}?e=${sec}` }, error: null,
  }));
  const from = vi.fn(() => ({ createSignedUrl }));
  const client = { storage: { from } } as unknown as AppSupabaseClient;
  return { client, from, createSignedUrl };
}

describe("đường dẫn bản ghi", () => {
  it("tạo đường dẫn theo chủ nhân", () => {
    expect(recordingPath(uuidA, "a1.wav")).toBe(`${uuidA}/a1.wav`);
  });

  it("từ chối user, tên file và định dạng không hợp lệ", () => {
    expect(() => recordingPath("abc", "a.wav")).toThrow("Đường dẫn bản ghi không hợp lệ");
    expect(() => recordingPath(uuidA, "../x.wav")).toThrow();
    expect(() => recordingPath(uuidA, "a.mp3")).toThrow();
    expect(() => recordingPath(uuidA, ".hidden.wav")).toThrow();
  });

  it("chỉ chấp nhận file ngay trong thư mục của chủ nhân", () => {
    expect(isOwnRecordingPath(uuidA, `${uuidB}/a.wav`)).toBe(false);
    expect(isOwnRecordingPath(uuidA, `${uuidA}/a.wav`)).toBe(true);
    expect(isOwnRecordingPath(uuidA, `${uuidA}/sub/a.wav`)).toBe(false);
    expect(isOwnRecordingPath("abc", "abc/a.wav")).toBe(false);
    expect(isOwnRecordingPath(uuidA, `${uuidA}/a.mp3`)).toBe(false);
  });
});

describe("URL ký của bản ghi", () => {
  it("giới hạn thời hạn từ 1 đến 3600 giây", () => {
    expect(clampSignedUrlSeconds(7200)).toBe(3600);
    expect(clampSignedUrlSeconds(60)).toBe(60);
    expect(clampSignedUrlSeconds(0)).toBe(1);
    expect(clampSignedUrlSeconds(NaN)).toBe(3600);
    expect(clampSignedUrlSeconds(Infinity)).toBe(3600);
    expect(clampSignedUrlSeconds(-10)).toBe(1);
    expect(clampSignedUrlSeconds(60.9)).toBe(60);
  });

  it("ký URL trong bucket recordings với tối đa 3600 giây", async () => {
    const { client, from, createSignedUrl } = mockClient();
    const path = `${uuidA}/a.wav`;
    await expect(createRecordingSignedUrl(client, uuidA, path, 7200))
      .resolves.toBe(`https://x/recordings/${path}?e=3600`);
    expect(from).toHaveBeenCalledWith("recordings");
    expect(createSignedUrl).toHaveBeenCalledWith(path, 3600);
  });

  it("từ chối bản ghi người khác trước khi gọi storage", async () => {
    const { client, from, createSignedUrl } = mockClient();
    await expect(createRecordingSignedUrl(client, uuidA, `${uuidB}/a.wav`))
      .rejects.toThrow("Không được truy cập bản ghi của người khác");
    expect(from).not.toHaveBeenCalled();
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("truyền lỗi storage cho bên gọi", async () => {
    const client = {
      storage: { from: () => ({ createSignedUrl: vi.fn(async () => ({
        data: null, error: { message: "Object not found" },
      })) }) },
    } as unknown as AppSupabaseClient;
    await expect(createRecordingSignedUrl(client, uuidA, `${uuidA}/a.wav`))
      .rejects.toThrow("Object not found");
  });
});
