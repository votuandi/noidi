import { describe, expect, it } from "vitest";
import { ScoringError } from "./types";
import {
  encodeWav16kMono,
  MAX_ASSESS_AUDIO_SECONDS,
  MAX_ASSESS_WAV_BYTES,
  parseWavInfo,
} from "./wav";

function makeSine(sampleRate: number, seconds: number): Float32Array {
  const length = Math.round(sampleRate * seconds);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
  }
  return out;
}

describe("encodeWav16kMono & parseWavInfo", () => {
  it("đóng gói và đọc lại WAV 16 kHz mono chính xác", () => {
    const wav = encodeWav16kMono(makeSine(16_000, 1.5), 16_000);
    const info = parseWavInfo(wav);

    expect(info.sampleRate).toBe(16_000);
    expect(info.channels).toBe(1);
    expect(info.bitsPerSample).toBe(16);
    expect(info.dataBytes).toBe(48_000);
    expect(info.durationMs).toBe(1500);
    expect(info.audioSeconds).toBe(1.5);
  });

  it("resample tuyến tính từ 48 kHz về 16 kHz giữ đúng thời lượng", () => {
    const wav = encodeWav16kMono(makeSine(48_000, 2), 48_000);
    const info = parseWavInfo(wav);

    expect(info.sampleRate).toBe(16_000);
    expect(info.durationMs).toBe(2000);
    expect(info.audioSeconds).toBe(2);
  });

  it("từ chối dữ liệu không phải RIFF/WAVE", () => {
    const junk = new Uint8Array(100).fill(65);
    expect(() => parseWavInfo(junk)).toThrowError(ScoringError);
    try {
      parseWavInfo(junk);
    } catch (err) {
      expect((err as ScoringError).code).toBe("invalid_audio");
    }
  });

  it("từ chối WAV sai tần số lấy mẫu hoặc stereo", () => {
    const wav = encodeWav16kMono(makeSine(16_000, 0.5), 16_000);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

    // Đổi sample rate sang 44100
    view.setUint32(24, 44_100, true);
    expect(() => parseWavInfo(wav)).toThrowError(ScoringError);

    // Khôi phục sample rate, đổi sang 2 kênh
    view.setUint32(24, 16_000, true);
    view.setUint16(22, 2, true);
    expect(() => parseWavInfo(wav)).toThrowError(ScoringError);
  });

  it("chống giả header: từ chối khi chunk data khai báo lớn hơn buffer thật", () => {
    const wav = encodeWav16kMono(makeSine(16_000, 0.5), 16_000);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    view.setUint32(40, wav.byteLength * 10, true);

    expect(() => parseWavInfo(wav)).toThrowError(ScoringError);
  });

  it("từ chối WAV dài quá giới hạn giây và quá dung lượng", () => {
    const overSeconds = encodeWav16kMono(
      new Float32Array(16_000 * (MAX_ASSESS_AUDIO_SECONDS + 1)),
      16_000,
    );
    expect(() => parseWavInfo(overSeconds)).toThrowError(ScoringError);

    const overBytes = new Uint8Array(MAX_ASSESS_WAV_BYTES + 1);
    expect(() => parseWavInfo(overBytes)).toThrowError(ScoringError);
  });
});
