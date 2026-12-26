import { describe, expect, it } from "vitest";
import { MAX_VIDEO_BYTES, validateConsentFile, validateVideoFile, validateWavFile } from "./consent";

function makeMp4Bytes(): Uint8Array {
  const bytes = new Uint8Array(16);
  bytes.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], 0); // ....ftypisom
  return bytes;
}

function makeWebmBytes(): Uint8Array {
  return new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
}

describe("validateVideoFile", () => {
  it("chấp nhận MP4, MOV với magic bytes ftyp và WebM, MKV với EBML header", () => {
    expect(validateVideoFile("clip.mp4", makeMp4Bytes())).toEqual({
      ok: true,
      ext: ".mp4",
      mimeType: "video/mp4",
    });
    expect(validateVideoFile("clip.MOV", makeMp4Bytes())).toEqual({
      ok: true,
      ext: ".mov",
      mimeType: "video/quicktime",
    });
    expect(validateVideoFile("clip.webm", makeWebmBytes())).toEqual({
      ok: true,
      ext: ".webm",
      mimeType: "video/webm",
    });
    expect(validateVideoFile("clip.mkv", makeWebmBytes())).toEqual({
      ok: true,
      ext: ".mkv",
      mimeType: "video/x-matroska",
    });
  });

  it("từ chối tên file path traversal, đuôi lạ, file rỗng, magic bytes giả hoặc vượt 50 MB", () => {
    expect(validateVideoFile("../evil.mp4", makeMp4Bytes()).ok).toBe(false);
    expect(validateVideoFile("a/b.mp4", makeMp4Bytes()).ok).toBe(false);
    expect(validateVideoFile("clip.avi", makeMp4Bytes()).ok).toBe(false);
    expect(validateVideoFile("clip.mp4", new Uint8Array()).ok).toBe(false);
    expect(validateVideoFile("clip.mp4", new TextEncoder().encode("not a real mp4 file")).ok).toBe(false);
    expect(validateVideoFile("clip.webm", makeMp4Bytes()).ok).toBe(false);
    const oversized = new Uint8Array(MAX_VIDEO_BYTES + 1);
    oversized.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);
    expect(validateVideoFile("big.mp4", oversized).ok).toBe(false);
  });
});

describe("validateWavFile & validateConsentFile", () => {
  it("kiểm tra header WAV và PDF cơ bản", () => {
    const wav = new Uint8Array(44);
    wav.set([0x52, 0x49, 0x46, 0x46], 0);
    wav.set([0x57, 0x41, 0x56, 0x45], 8);
    expect(validateWavFile(wav).ok).toBe(true);
    expect(validateWavFile(new Uint8Array([1, 2, 3])).ok).toBe(false);

    const pdf = new TextEncoder().encode("%PDF-1.4\n%%EOF\n");
    expect(validateConsentFile("consent.pdf", pdf).ok).toBe(true);
    expect(validateConsentFile("consent.pdf", new TextEncoder().encode("fake")).ok).toBe(false);
  });
});
