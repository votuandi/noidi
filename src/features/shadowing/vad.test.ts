import { describe, expect, it } from "vitest";
import {
  computeMaxRecordMs,
  createVadTracker,
  trimSilence,
  VAD_MAX_DURATION_CAP_MS,
  VAD_MIN_MAX_DURATION_MS,
} from "./vad";

const SR = 16_000;

function makeTone(durationMs: number, amplitude: number): Float32Array {
  const count = Math.round((SR * durationMs) / 1000);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / SR);
  }
  return out;
}

function makeSilence(durationMs: number): Float32Array {
  return new Float32Array(Math.round((SR * durationMs) / 1000));
}

describe("computeMaxRecordMs", () => {
  it("kẹp 2× thời lượng câu trong [4000, 25000] ms", () => {
    expect(computeMaxRecordMs(1000)).toBe(VAD_MIN_MAX_DURATION_MS);
    expect(computeMaxRecordMs(3500)).toBe(7000);
    expect(computeMaxRecordMs(20000)).toBe(VAD_MAX_DURATION_CAP_MS);
  });
});

describe("createVadTracker", () => {
  it("dừng với stopReason='silence' sau 0.8 s im lặng kể từ khi đã nói", () => {
    const tracker = createVadTracker({
      sampleRate: SR,
      sentenceDurationMs: 3000,
      initialNoiseRms: 0.002,
    });

    // Nói 400 ms (4 khối × 100 ms)
    for (let i = 0; i < 4; i++) {
      const step = tracker.push(makeTone(100, 0.2));
      expect(step.state).toBe("speaking");
      expect(step.stopReason).toBeNull();
    }

    // Im lặng 700 ms → vẫn trailing
    for (let i = 0; i < 7; i++) {
      const step = tracker.push(makeSilence(100));
      expect(step.state).toBe("trailing");
      expect(step.stopReason).toBeNull();
    }

    // Thêm 100 ms im lặng (tổng 800 ms) → dừng silence
    const stopped = tracker.push(makeSilence(100));
    expect(stopped.state).toBe("stopped");
    expect(stopped.stopReason).toBe("silence");
  });

  it("dừng cứng với stopReason='max_duration' tại 2× thời lượng câu", () => {
    const tracker = createVadTracker({
      sampleRate: SR,
      sentenceDurationMs: 2500, // max = 5000 ms
      initialNoiseRms: 0.002,
    });

    let last = tracker.push(makeTone(100, 0.2));
    for (let i = 1; i < 50; i++) {
      last = tracker.push(makeTone(100, 0.2));
    }
    expect(last.state).toBe("stopped");
    expect(last.stopReason).toBe("max_duration");
    expect(last.elapsedMs).toBe(5000);
  });

  it("trả stopReason='no_speech' nếu giữ im lặng hết thời lượng tối đa", () => {
    const tracker = createVadTracker({
      sampleRate: SR,
      sentenceDurationMs: 1500, // max = 4000 ms
      initialNoiseRms: 0.002,
    });

    let last = tracker.push(makeSilence(100));
    for (let i = 1; i < 40; i++) {
      last = tracker.push(makeSilence(100));
    }
    expect(last.state).toBe("stopped");
    expect(last.stopReason).toBe("no_speech");
  });
});

describe("trimSilence", () => {
  it("cắt khoảng lặng hai đầu và giữ đệm 150 ms", () => {
    const lead = makeSilence(500);
    const speech = makeTone(600, 0.2);
    const tail = makeSilence(500);
    const combined = new Float32Array(lead.length + speech.length + tail.length);
    combined.set(lead, 0);
    combined.set(speech, lead.length);
    combined.set(tail, lead.length + speech.length);

    const res = trimSilence(combined, SR);
    expect(res.hadSpeech).toBe(true);
    // Đã cắt ~350 ms mỗi đầu (500 - 150)
    expect(res.trimmedStartMs).toBeGreaterThanOrEqual(330);
    expect(res.trimmedStartMs).toBeLessThanOrEqual(370);
    expect(res.trimmedEndMs).toBeGreaterThanOrEqual(330);
    expect(res.trimmedEndMs).toBeLessThanOrEqual(370);
    // Tổng còn lại ~900 ms (600 + 150 + 150)
    const remainingMs = (res.trimmed.length / SR) * 1000;
    expect(remainingMs).toBeGreaterThanOrEqual(880);
    expect(remainingMs).toBeLessThanOrEqual(920);
  });

  it("trả hadSpeech=false và mảng rỗng nếu toàn bộ là im lặng", () => {
    const res = trimSilence(makeSilence(1000), SR);
    expect(res.hadSpeech).toBe(false);
    expect(res.trimmed.length).toBe(0);
  });

  it("dùng ngưỡng đã hiệu chỉnh từ tracker.getThreshold() để loại tiếng ồn nền trong phòng ồn", () => {
    // Phòng ồn có noiseRms = 0.03 -> threshold = 0.075 (> ngưỡng sàn 0.015)
    const tracker = createVadTracker({
      sampleRate: SR,
      sentenceDurationMs: 2000,
      initialNoiseRms: 0.03,
    });
    expect(tracker.getThreshold()).toBeCloseTo(0.075, 5);

    // Tiếng ồn nền biên độ 0.04 (RMS ~0.028 > 0.015 nhưng < 0.075)
    const noisyFloor = makeTone(600, 0.04);
    const trimmed = trimSilence(noisyFloor, SR, { threshold: tracker.getThreshold() });
    expect(trimmed.hadSpeech).toBe(false);
    expect(trimmed.trimmed.length).toBe(0);
  });
});
