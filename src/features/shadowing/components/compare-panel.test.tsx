import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssessmentResult, SavedRecordingPair } from "../../../lib/scoring/types";
import type { ReferenceWordLike } from "../../scoring/feedback";
import { resolveSentenceCompareSteps, resolveWordCompareSteps } from "../compare";
import {
  ComparePanel,
  createComparePlaybackController,
  PAUSE_BETWEEN_MS,
  type CompareAudioLike,
  type ComparePlaybackSnapshot,
} from "./compare-panel";

function makeFakeAudio(opts?: { rejectPlay?: boolean; readyState?: number }) {
  const listeners: Record<"ended" | "timeupdate" | "loadedmetadata" | "error", Set<() => void>> = {
    ended: new Set(),
    timeupdate: new Set(),
    loadedmetadata: new Set(),
    error: new Set(),
  };
  let playing = false;
  let readyState = opts?.readyState ?? 4;
  const playCalls: number[] = [];
  let pauseCount = 0;

  const audio: CompareAudioLike & {
    readonly isPlaying: boolean;
    readonly playCalls: number[];
    readonly pauseCount: number;
    triggerEnded: () => void;
    triggerLoadedMetadata: () => void;
    advanceToMs: (ms: number) => void;
  } = {
    currentTime: 0,
    ended: false,
    get readyState() {
      return readyState;
    },
    get isPlaying() {
      return playing;
    },
    get playCalls() {
      return playCalls;
    },
    get pauseCount() {
      return pauseCount;
    },
    play() {
      playCalls.push(Math.round(this.currentTime * 1000));
      if (opts?.rejectPlay) {
        return Promise.reject(new Error("Autoplay blocked"));
      }
      playing = true;
      return Promise.resolve();
    },
    pause() {
      playing = false;
      pauseCount += 1;
    },
    addEventListener(type, listener) {
      listeners[type].add(listener);
    },
    removeEventListener(type, listener) {
      listeners[type].delete(listener);
    },
    triggerEnded() {
      playing = false;
      for (const cb of [...listeners.ended]) cb();
    },
    triggerLoadedMetadata() {
      readyState = 1;
      for (const cb of [...listeners.loadedmetadata]) cb();
    },
    advanceToMs(ms: number) {
      this.currentTime = ms / 1000;
      for (const cb of [...listeners.timeupdate]) cb();
    },
  };
  return audio;
}

const SAMPLE_RESULT: AssessmentResult = {
  provider: "fake",
  referenceText: "Could you send me",
  locale: "en-US",
  overall: 76,
  accuracy: 78,
  fluency: 75,
  completeness: 75,
  prosody: 74,
  latencyMs: 120,
  audioSeconds: 2.1,
  attemptId: "attempt-latest",
  words: [
    {
      index: 0,
      word: "Could",
      score: 90,
      errorType: "none",
      startMs: 50,
      endMs: 320,
      phonemes: [],
    },
    {
      index: 1,
      word: "you",
      score: 68,
      errorType: "none",
      startMs: 340,
      endMs: 540,
      phonemes: [],
    },
    {
      index: 2,
      word: "send",
      score: 0,
      errorType: "omission",
      startMs: null,
      endMs: null,
      phonemes: [],
    },
  ],
};

const REF_WORDS: ReferenceWordLike[] = [
  { t: "Could", s: 1000, e: 1280, stress: false, weak: false, linkNext: false },
  { t: "you", s: 1280, e: 1480, stress: false, weak: true, linkNext: false },
  { t: "send", s: 1480, e: 1820, stress: true, weak: false, linkNext: false },
];

const SAVED_PAIR: SavedRecordingPair = {
  first: {
    attemptId: "attempt-first",
    overall: 62,
    audioUrl: "/media/recordings/u1/first.wav?expires=9999&sig=abc",
    createdAt: "2026-12-19T08:00:00.000Z",
    words: SAMPLE_RESULT.words,
  },
  best: {
    attemptId: "attempt-best",
    overall: 84,
    audioUrl: "/media/recordings/u1/best.wav?expires=9999&sig=def",
    createdAt: "2026-12-19T09:00:00.000Z",
    words: SAMPLE_RESULT.words,
  },
};

describe("ComparePanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("render đầy đủ 2 dạng sóng, điều khiển, chip từ có nhãn a11y và thanh chọn bản đầu/tốt nhất", () => {
    const html = renderToStaticMarkup(
      <ComparePanel
        referenceAudioUrl="/media/lessons/demo.m4a"
        referenceRange={{ startMs: 1000, endMs: 3400 }}
        referenceWords={REF_WORDS}
        latestAudioUrl="blob:latest-wav"
        latestResult={SAMPLE_RESULT}
        savedRecordings={SAVED_PAIR}
        threshold={{ good: 80, warn: 60 }}
        onClose={() => undefined}
      />,
    );

    expect(html).toContain("So sánh câu gốc và giọng của bạn");
    expect(html).toContain('aria-label="Đóng so sánh"');
    expect(html).toContain("Câu gốc");
    expect(html).toContain("Giọng của bạn");
    expect(html).toContain("2.4s");
    expect(html).toContain("2.1s");
    expect(html).toContain("Phát so sánh");
    expect(html).toContain("Gốc → Bạn");
    expect(html).toContain("Lặp");
    expect(html).toContain("Cả câu");
    expect(html).toContain("Vừa ghi (76)");
    expect(html).toContain("Bản đầu tiên (62)");
    expect(html).toContain("Bản tốt nhất (84)");
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("(Tốt)");
    expect(html).toContain("(Cần chỉnh)");
    expect(html).toContain("(Bỏ sót)");
  });

  it("ẩn thanh chọn nguồn khi không có bản lưu khác và vô hiệu hóa nút Phát khi thiếu cả 2 audio", () => {
    const html = renderToStaticMarkup(
      <ComparePanel
        referenceAudioUrl={null}
        referenceRange={{ startMs: 0, endMs: 2000 }}
        referenceWords={REF_WORDS}
        latestAudioUrl={null}
        latestResult={SAMPLE_RESULT}
        savedRecordings={null}
        threshold={{ good: 80, warn: 60 }}
        onClose={() => undefined}
      />,
    );

    expect(html).not.toContain("Bản đầu tiên");
    expect(html).not.toContain("Bản tốt nhất");
    expect(html).toContain("disabled");
  });

  it("phát tuần tự Gốc -> Bạn với khoảng nghỉ 250ms và không bao giờ phát chồng 2 audio", async () => {
    const refAudio = makeFakeAudio();
    const userAudio = makeFakeAudio();
    const states: ComparePlaybackSnapshot["state"][] = [];

    const ctrl = createComparePlaybackController({
      getRefAudio: () => refAudio,
      getUserAudio: () => userAudio,
      getRefUrl: () => "/media/lessons/demo.m4a",
      getUserUrl: () => "blob:user",
      getRefRange: () => ({ startMs: 1000, endMs: 3400 }),
      getUserDurationMs: () => 2100,
      isLooping: () => false,
      onUpdate: (snap) => states.push(snap.state),
      scheduleFrame: () => 0,
      cancelFrame: () => undefined,
    });

    const steps = resolveSentenceCompareSteps("ref-first", { startMs: 1000, endMs: 3400 }, 2100);
    ctrl.start(steps);
    await Promise.resolve();

    expect(refAudio.isPlaying).toBe(true);
    expect(userAudio.isPlaying).toBe(false);
    expect(refAudio.playCalls).toEqual([1000]);

    // Kết thúc câu gốc -> nghỉ 250ms
    refAudio.advanceToMs(3400);
    expect(refAudio.isPlaying).toBe(false);
    expect(userAudio.isPlaying).toBe(false);
    expect(states[states.length - 1]).toBe("pause_between");

    // Sau 250ms -> phát giọng người học
    vi.advanceTimersByTime(PAUSE_BETWEEN_MS);
    await Promise.resolve();
    expect(refAudio.isPlaying).toBe(false);
    expect(userAudio.isPlaying).toBe(true);
    expect(userAudio.playCalls).toEqual([0]);

    // Kết thúc giọng người học -> về idle
    userAudio.triggerEnded();
    expect(userAudio.isPlaying).toBe(false);
    expect(states[states.length - 1]).toBe("idle");
  });

  it("hỗ trợ đổi thứ tự Bạn -> Gốc, chế độ Lặp, phát từ riêng lẻ và dừng sạch khi hủy/ẩn tab", async () => {
    const refAudio = makeFakeAudio();
    const userAudio = makeFakeAudio();
    let looping = true;
    const states: ComparePlaybackSnapshot["state"][] = [];

    const ctrl = createComparePlaybackController({
      getRefAudio: () => refAudio,
      getUserAudio: () => userAudio,
      getRefUrl: () => "/media/lessons/demo.m4a",
      getUserUrl: () => "blob:user",
      getRefRange: () => ({ startMs: 1000, endMs: 3400 }),
      getUserDurationMs: () => 2100,
      isLooping: () => looping,
      onUpdate: (snap) => states.push(snap.state),
      scheduleFrame: () => 0,
      cancelFrame: () => undefined,
    });

    // 1. Phát từ theo thứ tự Bạn -> Gốc với Lặp bật
    const wordRes = resolveWordCompareSteps("user-first", SAMPLE_RESULT.words[0], REF_WORDS[0]);
    ctrl.start(wordRes.steps);
    await Promise.resolve();

    expect(userAudio.isPlaying).toBe(true);
    expect(userAudio.playCalls).toEqual([50]);

    userAudio.advanceToMs(320);
    vi.advanceTimersByTime(PAUSE_BETWEEN_MS);
    await Promise.resolve();
    expect(refAudio.isPlaying).toBe(true);
    expect(refAudio.playCalls).toEqual([960]); // 1000 - 40ms padding

    // Xong lượt 1 với Lặp bật -> tự quay lại bước 0 sau 250ms
    refAudio.advanceToMs(1320);
    expect(states[states.length - 1]).toBe("pause_between");
    vi.advanceTimersByTime(PAUSE_BETWEEN_MS);
    await Promise.resolve();
    expect(userAudio.playCalls).toEqual([50, 50]);

    // 2. Đang nghỉ giữa 2 bản mà dispose() (như visibilitychange hidden / unmount) -> không được phát tiếp
    userAudio.advanceToMs(320);
    expect(states[states.length - 1]).toBe("pause_between");
    looping = false;
    ctrl.dispose();
    vi.advanceTimersByTime(PAUSE_BETWEEN_MS * 2);
    await Promise.resolve();
    expect(refAudio.isPlaying).toBe(false);
    expect(userAudio.isPlaying).toBe(false);
    expect(refAudio.playCalls).toEqual([960]);
    expect(states[states.length - 1]).toBe("idle");
  });

  it("chuyển sang trạng thái error khi audio.play() bị trình duyệt từ chối", async () => {
    const refAudio = makeFakeAudio({ rejectPlay: true });
    const userAudio = makeFakeAudio();
    const states: ComparePlaybackSnapshot["state"][] = [];

    const ctrl = createComparePlaybackController({
      getRefAudio: () => refAudio,
      getUserAudio: () => userAudio,
      getRefUrl: () => "/media/lessons/demo.m4a",
      getUserUrl: () => "blob:user",
      getRefRange: () => ({ startMs: 0, endMs: 2000 }),
      getUserDurationMs: () => 2000,
      isLooping: () => false,
      onUpdate: (snap) => states.push(snap.state),
      scheduleFrame: () => 0,
      cancelFrame: () => undefined,
    });

    ctrl.start(resolveSentenceCompareSteps("ref-first", { startMs: 0, endMs: 2000 }, 2000));
    await Promise.resolve();
    await Promise.resolve();
    expect(states[states.length - 1]).toBe("error");
  });

  it("đợi loadedmetadata trước khi seek và play khi readyState = 0 với startMs > 0", async () => {
    const refAudio = makeFakeAudio({ readyState: 0 });
    const userAudio = makeFakeAudio({ readyState: 4 });
    const states: ComparePlaybackSnapshot["state"][] = [];

    const ctrl = createComparePlaybackController({
      getRefAudio: () => refAudio,
      getUserAudio: () => userAudio,
      getRefUrl: () => "/media/lessons/demo.m4a",
      getUserUrl: () => "blob:user",
      getRefRange: () => ({ startMs: 4200, endMs: 6500 }),
      getUserDurationMs: () => 2000,
      isLooping: () => false,
      onUpdate: (snap) => states.push(snap.state),
      scheduleFrame: () => 0,
      cancelFrame: () => undefined,
    });

    ctrl.start(resolveSentenceCompareSteps("ref-first", { startMs: 4200, endMs: 6500 }, 2000));
    await Promise.resolve();
    // Chưa gọi play trước khi loadedmetadata
    expect(refAudio.playCalls).toEqual([]);
    expect(states[states.length - 1]).toBe("playing_ref");

    // Khi metadata sẵn sàng mới seek đúng 4200ms và play
    refAudio.triggerLoadedMetadata();
    await Promise.resolve();
    expect(refAudio.playCalls).toEqual([4200]);
    expect(refAudio.isPlaying).toBe(true);

    // Nếu stop() trong lúc chờ metadata ở lượt mới -> loadedmetadata sau đó không được kích hoạt play
    const refAudio2 = makeFakeAudio({ readyState: 0 });
    const ctrl2 = createComparePlaybackController({
      getRefAudio: () => refAudio2,
      getUserAudio: () => userAudio,
      getRefUrl: () => "/media/lessons/demo.m4a",
      getUserUrl: () => "blob:user",
      getRefRange: () => ({ startMs: 5000, endMs: 7000 }),
      getUserDurationMs: () => 2000,
      isLooping: () => false,
      onUpdate: () => undefined,
      scheduleFrame: () => 0,
      cancelFrame: () => undefined,
    });
    ctrl2.start(resolveSentenceCompareSteps("ref-first", { startMs: 5000, endMs: 7000 }, 2000));
    ctrl2.stop();
    refAudio2.triggerLoadedMetadata();
    await Promise.resolve();
    expect(refAudio2.playCalls).toEqual([]);
  });
});
