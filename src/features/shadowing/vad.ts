export const VAD_SILENCE_STOP_MS = 800;
export const VAD_MIN_MAX_DURATION_MS = 4_000;
export const VAD_MAX_DURATION_CAP_MS = 25_000;
export const VAD_MIN_SPEECH_MS = 120;
export const VAD_TRIM_PAD_MS = 150;

const VAD_MIN_THRESHOLD = 0.015;
const VAD_NOISE_MULTIPLIER = 2.5;
const VAD_CALIBRATION_MS = 150;
const TRIM_WINDOW_MS = 20;

export type VadState = "waiting" | "speaking" | "trailing" | "stopped";
export type VadStopReason = null | "silence" | "max_duration" | "no_speech";

export interface VadStep {
  level: number;
  state: VadState;
  stopReason: VadStopReason;
  elapsedMs: number;
}

export interface VadTrackerOptions {
  sampleRate: number;
  sentenceDurationMs: number;
  initialNoiseRms?: number;
}

export function computeMaxRecordMs(sentenceDurationMs: number): number {
  const safe = Number.isFinite(sentenceDurationMs) && sentenceDurationMs > 0 ? sentenceDurationMs : 0;
  return Math.max(
    VAD_MIN_MAX_DURATION_MS,
    Math.min(VAD_MAX_DURATION_CAP_MS, Math.round(safe * 2)),
  );
}

function rmsOf(samples: Float32Array, start = 0, end = samples.length): number {
  const length = end - start;
  if (length <= 0) return 0;
  let sumSq = 0;
  for (let i = start; i < end; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  return Math.sqrt(sumSq / length);
}

/**
 * Máy trạng thái VAD chạy theo từng khối mẫu PCM:
 * - Tự hiệu chỉnh ngưỡng nền từ `initialNoiseRms` hoặc 150 ms đầu tiên.
 * - Dừng `"silence"` sau 800 ms im lặng kể từ khi đã nói >= 120 ms.
 * - Dừng `"max_duration"` hoặc `"no_speech"` khi vượt `computeMaxRecordMs(sentenceDurationMs)`.
 */
export function createVadTracker(opts: VadTrackerOptions) {
  const sampleRate = opts.sampleRate > 0 ? opts.sampleRate : 16_000;
  const maxRecordMs = computeMaxRecordMs(opts.sentenceDurationMs);

  let calibrated = typeof opts.initialNoiseRms === "number" && Number.isFinite(opts.initialNoiseRms) && opts.initialNoiseRms >= 0;
  let noiseRms = calibrated ? (opts.initialNoiseRms as number) : 0;
  let calibSumSq = 0;
  let calibSamples = 0;

  let totalSamples = 0;
  let speechMs = 0;
  let trailingSilenceMs = 0;
  let state: VadState = "waiting";
  let stopReason: VadStopReason = null;

  function currentThreshold(): number {
    return Math.max(VAD_MIN_THRESHOLD, noiseRms * VAD_NOISE_MULTIPLIER);
  }

  return {
    getThreshold(): number {
      return currentThreshold();
    },

    push(samples: Float32Array): VadStep {
      if (state === "stopped") {
        return {
          level: 0,
          state,
          stopReason,
          elapsedMs: Math.round((totalSamples / sampleRate) * 1000),
        };
      }

      const chunkMs = (samples.length / sampleRate) * 1000;
      totalSamples += samples.length;
      const elapsedMs = Math.round((totalSamples / sampleRate) * 1000);
      const rms = rmsOf(samples);
      const level = Math.min(1, rms * 5);

      if (!calibrated) {
        for (let i = 0; i < samples.length; i++) {
          calibSumSq += samples[i] * samples[i];
        }
        calibSamples += samples.length;
        const calibMs = (calibSamples / sampleRate) * 1000;
        if (calibMs >= VAD_CALIBRATION_MS) {
          noiseRms = Math.sqrt(calibSumSq / Math.max(1, calibSamples));
          calibrated = true;
        }
      }

      const threshold = currentThreshold();
      const isSpeech = rms >= threshold;

      if (isSpeech) {
        speechMs += chunkMs;
        trailingSilenceMs = 0;
        state = "speaking";
      } else if (speechMs > 0) {
        trailingSilenceMs += chunkMs;
        state = "trailing";
      } else {
        state = "waiting";
      }

      if (speechMs >= VAD_MIN_SPEECH_MS && trailingSilenceMs >= VAD_SILENCE_STOP_MS) {
        state = "stopped";
        stopReason = "silence";
      } else if (elapsedMs >= maxRecordMs) {
        state = "stopped";
        stopReason = speechMs >= VAD_MIN_SPEECH_MS ? "max_duration" : "no_speech";
      }

      return { level, state, stopReason, elapsedMs };
    },
  };
}

export interface TrimSilenceOptions {
  threshold?: number;
  padMs?: number;
}

export interface TrimSilenceResult {
  trimmed: Float32Array;
  hadSpeech: boolean;
  trimmedStartMs: number;
  trimmedEndMs: number;
}

/**
 * Cắt khoảng lặng hai đầu theo cửa sổ RMS 20 ms và giữ đệm `padMs` (mặc định 150 ms).
 */
export function trimSilence(
  samples: Float32Array,
  sampleRate: number,
  opts?: TrimSilenceOptions,
): TrimSilenceResult {
  if (samples.length === 0 || sampleRate <= 0) {
    return { trimmed: new Float32Array(0), hadSpeech: false, trimmedStartMs: 0, trimmedEndMs: 0 };
  }

  const threshold = opts?.threshold ?? VAD_MIN_THRESHOLD;
  const padMs = opts?.padMs ?? VAD_TRIM_PAD_MS;
  const windowSize = Math.max(1, Math.round((sampleRate * TRIM_WINDOW_MS) / 1000));

  let firstActive = -1;
  let lastActive = -1;

  for (let start = 0; start < samples.length; start += windowSize) {
    const end = Math.min(samples.length, start + windowSize);
    if (rmsOf(samples, start, end) >= threshold) {
      if (firstActive === -1) firstActive = start;
      lastActive = end;
    }
  }

  if (firstActive === -1 || lastActive === -1) {
    return { trimmed: new Float32Array(0), hadSpeech: false, trimmedStartMs: 0, trimmedEndMs: 0 };
  }

  const padSamples = Math.round((sampleRate * padMs) / 1000);
  const sliceStart = Math.max(0, firstActive - padSamples);
  const sliceEnd = Math.min(samples.length, lastActive + padSamples);

  return {
    trimmed: samples.slice(sliceStart, sliceEnd),
    hadSpeech: true,
    trimmedStartMs: Math.round((sliceStart / sampleRate) * 1000),
    trimmedEndMs: Math.round(((samples.length - sliceEnd) / sampleRate) * 1000),
  };
}
