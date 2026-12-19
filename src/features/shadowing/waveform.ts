export const DEFAULT_WAVEFORM_BARS = 56;

const MIN_PEAK = 0.08;
const MAX_CACHE_ENTRIES = 8;

const audioBufferCache = new Map<string, Promise<AudioBuffer>>();

function normalizeBarCount(barCount: number): number {
  if (!Number.isFinite(barCount) || barCount < 1) return DEFAULT_WAVEFORM_BARS;
  return Math.max(1, Math.min(256, Math.floor(barCount)));
}

export function fallbackWaveformPeaks(barCount = DEFAULT_WAVEFORM_BARS): number[] {
  const count = normalizeBarCount(barCount);
  const peaks: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const val = 0.22 + 0.42 * Math.abs(Math.sin(i * 0.42 + 0.35));
    peaks.push(Math.max(MIN_PEAK, Math.min(1, Number(val.toFixed(3)))));
  }
  return peaks;
}

export function extractChannelPeaks(
  samples: Float32Array,
  barCount = DEFAULT_WAVEFORM_BARS,
  startRatio = 0,
  endRatio = 1,
): number[] {
  const count = normalizeBarCount(barCount);
  if (samples.length === 0) {
    return fallbackWaveformPeaks(count);
  }

  const clampedStart = Number.isFinite(startRatio) ? Math.max(0, Math.min(1, startRatio)) : 0;
  const clampedEnd = Number.isFinite(endRatio) ? Math.max(0, Math.min(1, endRatio)) : 1;
  const startIdx = Math.floor(samples.length * clampedStart);
  const endIdx = Math.ceil(samples.length * clampedEnd);
  const span = endIdx - startIdx;
  if (span <= 0) {
    return fallbackWaveformPeaks(count);
  }

  const rawPeaks = new Array<number>(count).fill(0);
  let maxPeak = 0;

  for (let bar = 0; bar < count; bar += 1) {
    const from = startIdx + Math.floor((bar * span) / count);
    const to = Math.max(from + 1, startIdx + Math.floor(((bar + 1) * span) / count));
    const clampedTo = Math.min(endIdx, to);
    let peak = 0;
    for (let i = from; i < clampedTo; i += 1) {
      const amp = Math.abs(samples[i]);
      if (amp > peak) peak = amp;
    }
    rawPeaks[bar] = peak;
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak <= 0) {
    return new Array<number>(count).fill(MIN_PEAK);
  }

  return rawPeaks.map((peak) => {
    const normalized = peak / maxPeak;
    return Math.max(MIN_PEAK, Math.min(1, Number(normalized.toFixed(3))));
  });
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

export function extractWavPeaks(
  wavBytes: Uint8Array,
  barCount = DEFAULT_WAVEFORM_BARS,
): number[] {
  const count = normalizeBarCount(barCount);
  if (wavBytes.byteLength < 44) {
    return fallbackWaveformPeaks(count);
  }

  if (readAscii(wavBytes, 0, 4) !== "RIFF" || readAscii(wavBytes, 8, 4) !== "WAVE") {
    return fallbackWaveformPeaks(count);
  }

  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  let offset = 12;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBytes.byteLength) {
    const chunkId = readAscii(wavBytes, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataOffset = offset + 8;

    if (chunkId === "fmt " && chunkSize >= 16 && chunkDataOffset + 16 <= wavBytes.byteLength) {
      bitsPerSample = view.getUint16(chunkDataOffset + 14, true);
    } else if (chunkId === "data") {
      dataStart = chunkDataOffset;
      dataSize = Math.min(chunkSize, wavBytes.byteLength - chunkDataOffset);
      break;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    if (paddedSize < 0 || chunkDataOffset + paddedSize <= offset) break;
    offset = chunkDataOffset + paddedSize;
  }

  if (dataStart < 0 || bitsPerSample !== 16 || dataSize < 2) {
    return fallbackWaveformPeaks(count);
  }

  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    samples[i] = view.getInt16(dataStart + i * 2, true) / 32768;
  }

  return extractChannelPeaks(samples, count);
}

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function fetchAndDecodeAudio(url: string): Promise<AudioBuffer> {
  const existing = audioBufferCache.get(url);
  if (existing) {
    audioBufferCache.delete(url);
    audioBufferCache.set(url, existing);
    return existing;
  }

  const AudioCtx = resolveAudioContextCtor();
  if (!AudioCtx) {
    return Promise.reject(new Error("AudioContext không khả dụng"));
  }

  const promise = (async () => {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Không tải được audio (${res.status})`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      return await ctx.decodeAudioData(arrayBuffer.slice(0));
    } finally {
      await ctx.close().catch(() => undefined);
    }
  })().catch((err) => {
    audioBufferCache.delete(url);
    throw err;
  });

  if (audioBufferCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioBufferCache.keys().next().value;
    if (oldestKey !== undefined) {
      audioBufferCache.delete(oldestKey);
    }
  }
  audioBufferCache.set(url, promise);
  return promise;
}

export function clearWaveformCache(): void {
  audioBufferCache.clear();
}

export async function loadAudioWaveformPeaks(
  url: string,
  range?: { startMs: number; endMs: number },
  barCount = DEFAULT_WAVEFORM_BARS,
): Promise<{ peaks: number[]; durationMs: number | null }> {
  const count = normalizeBarCount(barCount);
  const fallbackDuration =
    range && Number.isFinite(range.startMs) && Number.isFinite(range.endMs) && range.endMs > range.startMs
      ? Math.round(range.endMs - range.startMs)
      : null;

  try {
    const buffer = await fetchAndDecodeAudio(url);
    const totalDurationMs =
      Number.isFinite(buffer.duration) && buffer.duration > 0
        ? Math.round(buffer.duration * 1000)
        : null;
    const samples = buffer.getChannelData(0);

    if (range && totalDurationMs && totalDurationMs > 0) {
      const startRatio = Math.max(0, Math.min(1, range.startMs / totalDurationMs));
      const endRatio = Math.max(startRatio, Math.min(1, range.endMs / totalDurationMs));
      return {
        peaks: extractChannelPeaks(samples, count, startRatio, endRatio),
        durationMs: Math.max(0, Math.round(range.endMs - range.startMs)),
      };
    }

    return {
      peaks: extractChannelPeaks(samples, count),
      durationMs: totalDurationMs ?? fallbackDuration,
    };
  } catch {
    return {
      peaks: fallbackWaveformPeaks(count),
      durationMs: fallbackDuration,
    };
  }
}
