import { ScoringError, type AssessMode } from "./types";

export const TARGET_WAV_SAMPLE_RATE = 16_000;
export const TARGET_WAV_CHANNELS = 1;
export const TARGET_WAV_BITS_PER_SAMPLE = 16;
export const TARGET_WAV_BYTES_PER_SECOND =
  TARGET_WAV_SAMPLE_RATE * TARGET_WAV_CHANNELS * (TARGET_WAV_BITS_PER_SAMPLE / 8);

export const MAX_ASSESS_WAV_BYTES = 2 * 1024 * 1024;
export const MAX_ASSESS_AUDIO_SECONDS = 30;

export interface ModeAudioLimits {
  maxSeconds: number;
  maxBytes: number;
  maxReferenceTextLen: number;
  timeoutMs: number;
}

export function getModeAudioLimits(mode?: AssessMode): ModeAudioLimits {
  switch (mode) {
    case "shadow_text":
    case "shadow_blind":
      return {
        maxSeconds: 45,
        maxBytes: 2 * 1024 * 1024,
        maxReferenceTextLen: 1_200,
        timeoutMs: 15_000,
      };
    case "shadow_passage":
      return {
        maxSeconds: 180,
        maxBytes: 6 * 1024 * 1024,
        maxReferenceTextLen: 4_000,
        timeoutMs: 30_000,
      };
    case "repeat":
    default:
      return {
        maxSeconds: MAX_ASSESS_AUDIO_SECONDS,
        maxBytes: MAX_ASSESS_WAV_BYTES,
        maxReferenceTextLen: 500,
        timeoutMs: 8_000,
      };
  }
}

export interface WavInfo {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  dataOffset: number;
  dataBytes: number;
  durationMs: number;
  audioSeconds: number;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Kiểm tra header WAV 16 kHz mono 16-bit PCM và đo thời lượng từ chunk `data` thật.
 * Chống giả header: `dataBytes` không được vượt quá phần byte còn lại trong buffer.
 */
export function parseWavInfo(
  bytes: Uint8Array,
  opts?: { maxBytes?: number; maxSeconds?: number },
): WavInfo {
  const maxBytes = opts?.maxBytes ?? MAX_ASSESS_WAV_BYTES;
  const maxSeconds = opts?.maxSeconds ?? MAX_ASSESS_AUDIO_SECONDS;

  if (bytes.byteLength > maxBytes) {
    throw new ScoringError(
      "invalid_audio",
      `Bản ghi vượt quá dung lượng cho phép (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      { status: 413 },
    );
  }

  if (bytes.byteLength < 44) {
    throw new ScoringError("invalid_audio", "Tệp âm thanh không đúng định dạng WAV.");
  }

  if (readAscii(bytes, 0, 4) !== "RIFF" || readAscii(bytes, 8, 4) !== "WAVE") {
    throw new ScoringError("invalid_audio", "Tệp âm thanh thiếu chữ ký RIFF/WAVE hợp lệ.");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riffSize = view.getUint32(4, true);
  if (riffSize !== bytes.byteLength - 8) {
    throw new ScoringError("invalid_audio", "Kích thước RIFF trong header WAV không khớp tệp thật.");
  }

  let offset = 12;

  let fmtFound = false;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;

  let dataFound = false;
  let dataOffset = 0;
  let dataBytes = 0;

  while (offset < bytes.byteLength) {
    if (offset + 8 > bytes.byteLength) {
      throw new ScoringError("invalid_audio", "Tệp WAV chứa dữ liệu thừa không hợp lệ ở cuối tệp.");
    }

    const chunkId = readAscii(bytes, offset, 4);
    if (!/^[\x20-\x7E]{4}$/.test(chunkId)) {
      throw new ScoringError("invalid_audio", "Tệp WAV chứa mã chunk không hợp lệ.");
    }
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataOffset = offset + 8;
    const paddedChunkSize = chunkSize + (chunkSize % 2);
    const remaining = bytes.byteLength - chunkDataOffset;

    if (paddedChunkSize > remaining) {
      throw new ScoringError("invalid_audio", "Header WAV không khớp kích thước dữ liệu thực tế.");
    }

    if (chunkId === "fmt ") {
      if (chunkSize < 16) {
        throw new ScoringError("invalid_audio", "Chunk fmt trong WAV không hợp lệ.");
      }
      audioFormat = view.getUint16(chunkDataOffset, true);
      channels = view.getUint16(chunkDataOffset + 2, true);
      sampleRate = view.getUint32(chunkDataOffset + 4, true);
      bitsPerSample = view.getUint16(chunkDataOffset + 14, true);
      fmtFound = true;
    } else if (chunkId === "data") {
      if (dataFound) {
        throw new ScoringError("invalid_audio", "Tệp WAV không được chứa nhiều hơn một chunk data.");
      }
      dataOffset = chunkDataOffset;
      dataBytes = chunkSize;
      dataFound = true;
    }

    offset = chunkDataOffset + paddedChunkSize;
  }

  if (!fmtFound || !dataFound) {
    throw new ScoringError("invalid_audio", "Tệp WAV thiếu chunk fmt hoặc data.");
  }

  if (
    audioFormat !== 1 ||
    sampleRate !== TARGET_WAV_SAMPLE_RATE ||
    channels !== TARGET_WAV_CHANNELS ||
    bitsPerSample !== TARGET_WAV_BITS_PER_SAMPLE
  ) {
    throw new ScoringError(
      "invalid_audio",
      "Chỉ hỗ trợ WAV PCM 16 kHz, 1 kênh (mono), 16-bit.",
    );
  }

  if (dataBytes <= 0 || dataBytes % 2 !== 0) {
    throw new ScoringError("invalid_audio", "Bản ghi trống hoặc bị cắt cụt.");
  }

  const exactSeconds = dataBytes / TARGET_WAV_BYTES_PER_SECOND;
  if (exactSeconds > maxSeconds) {
    throw new ScoringError(
      "invalid_audio",
      `Bản ghi dài quá giới hạn ${maxSeconds} giây.`,
    );
  }

  const durationMs = Math.round(exactSeconds * 1000);
  const audioSeconds = Math.max(0.01, Math.ceil(exactSeconds * 100) / 100);

  return {
    sampleRate,
    channels,
    bitsPerSample,
    dataOffset,
    dataBytes,
    durationMs,
    audioSeconds,
  };
}

/**
 * Đóng gói lại một bản WAV 44-byte chuẩn chỉ chứa đúng phần PCM đã kiểm định (`dataOffset..dataOffset+dataBytes`),
 * loại bỏ hoàn toàn mọi chunk phụ trước khi gửi lên dịch vụ chấm phát âm.
 */
export function rebuildCleanWav16kMono(bytes: Uint8Array, info: WavInfo): Uint8Array {
  const out = new Uint8Array(44 + info.dataBytes);
  const view = new DataView(out.buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + info.dataBytes, true);
  writeAscii(view, 8, "WAVE");

  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, TARGET_WAV_CHANNELS, true);
  view.setUint32(24, TARGET_WAV_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_WAV_BYTES_PER_SECOND, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, TARGET_WAV_BITS_PER_SAMPLE, true);

  writeAscii(view, 36, "data");
  view.setUint32(40, info.dataBytes, true);

  out.set(bytes.subarray(info.dataOffset, info.dataOffset + info.dataBytes), 44);
  return out;
}

/**
 * Resample tuyến tính Float32Array về 16 kHz mono và đóng gói WAV PCM 16-bit LE (header 44 byte).
 */
export function encodeWav16kMono(samples: Float32Array, inputSampleRate: number): Uint8Array {
  if (!Number.isFinite(inputSampleRate) || inputSampleRate <= 0) {
    throw new ScoringError("invalid_audio", "Tần số lấy mẫu đầu vào không hợp lệ.");
  }

  let resampled: Float32Array;
  if (Math.round(inputSampleRate) === TARGET_WAV_SAMPLE_RATE) {
    resampled = samples;
  } else {
    const ratio = inputSampleRate / TARGET_WAV_SAMPLE_RATE;
    const targetLength = Math.max(0, Math.round(samples.length / ratio));
    resampled = new Float32Array(targetLength);
    for (let i = 0; i < targetLength; i++) {
      const srcIndex = i * ratio;
      const idx0 = Math.floor(srcIndex);
      const idx1 = Math.min(idx0 + 1, samples.length - 1);
      const frac = srcIndex - idx0;
      const s0 = samples[idx0] ?? 0;
      const s1 = samples[idx1] ?? s0;
      resampled[i] = s0 + (s1 - s0) * frac;
    }
  }

  const dataBytes = resampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");

  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, TARGET_WAV_CHANNELS, true);
  view.setUint32(24, TARGET_WAV_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_WAV_BYTES_PER_SECOND, true);
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, TARGET_WAV_BITS_PER_SAMPLE, true);

  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i] ?? 0));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}
