import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyObjectSignature } from "./objects";
import { clampSignedUrlSeconds, createRecordingSignedUrl, isOwnRecordingPath, recordingPath } from "./recordings";

const uuidA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const uuidB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

beforeEach(() => vi.stubEnv("AUTH_SECRET", "test-secret-test-secret-test-secret-1234"));
afterEach(() => vi.unstubAllEnvs());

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

  it("ký URL trong kho recordings với tối đa 3600 giây", () => {
    const now = Date.UTC(2026, 10, 7);
    const url = new URL(createRecordingSignedUrl(uuidA, `${uuidA}/a.wav`, 7200, now), "http://x");
    expect(url.pathname).toBe(`/media/recordings/${uuidA}/a.wav`);
    expect(Number(url.searchParams.get("expires"))).toBe(now / 1000 + 3600);
    expect(verifyObjectSignature("recordings", `${uuidA}/a.wav`, url.searchParams.get("expires"), url.searchParams.get("sig"), now)).toBe(true);
  });

  it("chữ ký hết hạn, sai đường dẫn hoặc sai khóa thì không hợp lệ", () => {
    const now = Date.UTC(2026, 10, 7);
    const url = new URL(createRecordingSignedUrl(uuidA, `${uuidA}/a.wav`, 60, now), "http://x");
    const expires = url.searchParams.get("expires"), sig = url.searchParams.get("sig");
    expect(verifyObjectSignature("recordings", `${uuidA}/a.wav`, expires, sig, now + 61_000)).toBe(false);
    expect(verifyObjectSignature("recordings", `${uuidB}/a.wav`, expires, sig, now)).toBe(false);
    expect(verifyObjectSignature("lessons", `${uuidA}/a.wav`, expires, sig, now)).toBe(false);
    expect(verifyObjectSignature("recordings", `${uuidA}/a.wav`, expires, "0".repeat(64), now)).toBe(false);
    expect(verifyObjectSignature("recordings", `${uuidA}/a.wav`, null, sig, now)).toBe(false);
    vi.stubEnv("AUTH_SECRET", "another-secret-another-secret-another-1");
    expect(verifyObjectSignature("recordings", `${uuidA}/a.wav`, expires, sig, now)).toBe(false);
  });

  it("từ chối bản ghi người khác", () => {
    expect(() => createRecordingSignedUrl(uuidA, `${uuidB}/a.wav`)).toThrow("Không được truy cập bản ghi của người khác");
  });
});
