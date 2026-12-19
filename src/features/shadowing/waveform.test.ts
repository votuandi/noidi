import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeWav16kMono } from "../../lib/scoring/wav";
import {
  clearWaveformCache,
  DEFAULT_WAVEFORM_BARS,
  extractChannelPeaks,
  extractWavPeaks,
  fallbackWaveformPeaks,
  loadAudioWaveformPeaks,
} from "./waveform";

describe("shadowing/waveform", () => {
  afterEach(() => {
    clearWaveformCache();
    vi.restoreAllMocks();
  });

  it("fallbackWaveformPeaks trả đúng số cột trong khoảng [0.08, 1]", () => {
    const peaks = fallbackWaveformPeaks(32);
    expect(peaks).toHaveLength(32);
    for (const p of peaks) {
      expect(p).toBeGreaterThanOrEqual(0.08);
      expect(p).toBeLessThanOrEqual(1);
    }
  });

  it("extractChannelPeaks chuẩn hóa đỉnh và hỗ trợ lát cắt startRatio..endRatio", () => {
    const samples = new Float32Array(100);
    // Nửa đầu biên độ 0.25, nửa sau biên độ 1.0
    for (let i = 0; i < 50; i += 1) samples[i] = 0.25;
    for (let i = 50; i < 100; i += 1) samples[i] = 1.0;

    const full = extractChannelPeaks(samples, 4);
    expect(full).toEqual([0.25, 0.25, 1, 1]);

    const firstHalf = extractChannelPeaks(samples, 2, 0, 0.5);
    expect(firstHalf).toEqual([1, 1]);

    const silent = extractChannelPeaks(new Float32Array(50), 4);
    expect(silent).toEqual([0.08, 0.08, 0.08, 0.08]);

    const empty = extractChannelPeaks(new Float32Array(0), 6);
    expect(empty).toHaveLength(6);
  });

  it("extractWavPeaks đọc đúng WAV PCM 16-bit và fallback khi dữ liệu hỏng/ngắn", () => {
    const samples = new Float32Array(1600);
    for (let i = 0; i < 800; i += 1) samples[i] = 0.2;
    for (let i = 800; i < 1600; i += 1) samples[i] = 0.8;

    const wav = encodeWav16kMono(samples, 16_000);
    const peaks = extractWavPeaks(wav, 4);
    expect(peaks).toHaveLength(4);
    expect(peaks[0]).toBeCloseTo(0.25, 1);
    expect(peaks[2]).toBeCloseTo(1, 2);

    const invalid = extractWavPeaks(new Uint8Array([1, 2, 3]), 10);
    expect(invalid).toHaveLength(10);
    expect(invalid).toEqual(fallbackWaveformPeaks(10));
  });

  it("loadAudioWaveformPeaks trả fallback khi không có AudioContext hoặc fetch lỗi", async () => {
    const res = await loadAudioWaveformPeaks("/media/lessons/missing.m4a", {
      startMs: 500,
      endMs: 2500,
    });
    expect(res.peaks).toHaveLength(DEFAULT_WAVEFORM_BARS);
    expect(res.durationMs).toBe(2000);
  });

  it("loadAudioWaveformPeaks cache AudioBuffer theo URL và không fetch lại cùng URL", async () => {
    const channel = new Float32Array(1000);
    for (let i = 0; i < 500; i += 1) channel[i] = 0.5;
    for (let i = 500; i < 1000; i += 1) channel[i] = 1.0;

    const fakeBuffer = {
      duration: 2.0,
      getChannelData: () => channel,
    } as unknown as AudioBuffer;

    const closeMock = vi.fn().mockResolvedValue(undefined);
    const decodeMock = vi.fn().mockResolvedValue(fakeBuffer);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(16),
    });

    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", {
      AudioContext: class {
        decodeAudioData = decodeMock;
        close = closeMock;
      },
    });

    const first = await loadAudioWaveformPeaks("/media/lessons/a.m4a", { startMs: 0, endMs: 1000 }, 4);
    const second = await loadAudioWaveformPeaks("/media/lessons/a.m4a", { startMs: 1000, endMs: 2000 }, 4);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(decodeMock).toHaveBeenCalledTimes(1);
    expect(first.durationMs).toBe(1000);
    expect(second.durationMs).toBe(1000);
    expect(first.peaks).toEqual([1, 1, 1, 1]);
    expect(second.peaks).toEqual([1, 1, 1, 1]);

    vi.unstubAllGlobals();
  });
});
