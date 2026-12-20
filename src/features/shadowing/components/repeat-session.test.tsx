import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScoringError, type AssessmentResult } from "../../../lib/scoring/types";
import type { PracticeItem } from "../chunks";
import type { VadRecorder, VadRecorderStartOptions, VadRecordResult } from "../vad-recorder";
import {
  createRepeatController,
  MAX_ATTEMPTS,
  RepeatSession,
  type ClipPlayerLike,
  type ScoringAdapterLike,
} from "./repeat-session";

const ITEMS: PracticeItem[] = [
  {
    key: "s1-full",
    segmentId: "s1",
    speakerLabel: "An",
    source: "missed",
    kind: "full",
    chunkIndex: 0,
    chunkTotal: 1,
    text: "Could you send me the report?",
    vi: "Bạn có thể gửi báo cáo cho tôi không?",
    startMs: 0,
    endMs: 2500,
    wordCount: 6,
  },
  {
    key: "s2-full",
    segmentId: "s2",
    speakerLabel: "Bình",
    source: "focus",
    kind: "full",
    chunkIndex: 0,
    chunkTotal: 1,
    text: "Sure, I will send it today.",
    vi: "Chắc chắn rồi, tôi sẽ gửi hôm nay.",
    startMs: 2600,
    endMs: 4800,
    wordCount: 6,
  },
];

function makeResult(overall: number): AssessmentResult {
  return {
    provider: "fake",
    referenceText: ITEMS[0].text,
    locale: "en-US",
    overall,
    accuracy: overall,
    fluency: overall,
    completeness: 100,
    prosody: overall,
    words: [
      {
        index: 0,
        word: "Could",
        score: overall,
        errorType: "none",
        startMs: 0,
        endMs: 300,
        phonemes: [],
      },
    ],
    latencyMs: 100,
    audioSeconds: 1.5,
  };
}

function makeHarness(overrides?: {
  mode?: "learner" | "preview";
  initialPreviousScores?: Record<string, number>;
}) {
  let lastClipOpts:
    | { playbackRate?: number; onEnded?: () => void; onError?: () => void }
    | undefined;
  const clip = {
    play: vi.fn<ClipPlayerLike["play"]>((_key, _range, opts) => {
      lastClipOpts = opts;
    }),
    stop: vi.fn<() => void>(),
  };

  let lastStartOpts: VadRecorderStartOptions | null = null;
  let recording = false;
  const recorder = {
    start: vi.fn<VadRecorder["start"]>(async (opts: VadRecorderStartOptions) => {
      recording = true;
      lastStartOpts = opts;
    }),
    stop: vi.fn<VadRecorder["stop"]>(async (): Promise<VadRecordResult> => {
      recording = false;
      const wavBytes = new Uint8Array([10, 20, 30, 40]);
      return {
        wavBytes,
        blob: new Blob([wavBytes], { type: "audio/wav" }),
        durationMs: 1200,
        hadSpeech: true,
        stopReason: "manual",
      };
    }),
    cancel: vi.fn<() => void>(() => {
      recording = false;
    }),
    setAutoStop: vi.fn<(enabled: boolean) => void>(),
    isRecording: () => recording,
  };

  const assessMock = vi.fn<ScoringAdapterLike["assess"]>(async () => makeResult(85));
  const scoringAdapter: ScoringAdapterLike = { assess: assessMock };
  const playCue = vi.fn(async () => undefined);
  const trackEvent = vi.fn();

  const controller = createRepeatController({
    lessonSlug: "standup-delay-b1",
    version: 1,
    mode: overrides?.mode ?? "learner",
    audioUrl: "/media/lessons/standup.m4a",
    items: ITEMS,
    initialNoiseDb: -45,
    initialPreviousScores: overrides?.initialPreviousScores,
    getClip: () => clip,
    getRecorder: () => recorder,
    getScoringAdapter: () => scoringAdapter,
    playCue,
    trackEvent,
    createTimer: () => ({ elapsedMs: () => 5000, stop: () => 5000 }),
  });

  return {
    controller,
    clip,
    recorder,
    assessMock,
    playCue,
    trackEvent,
    getLastClipOpts: () => lastClipOpts,
    getLastStartOpts: () => lastStartOpts,
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("RepeatSession & createRepeatController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("render mặc định bật Rảnh tay (aria-pressed='true') và tắt sang Thủ công tắt autoStop", () => {
    const html = renderToStaticMarkup(
      <RepeatSession
        lessonSlug="standup-delay-b1"
        version={1}
        mode="learner"
        audioUrl="/media/lessons/standup.m4a"
        items={ITEMS}
        initialNoiseDb={-45}
        onExit={() => undefined}
      />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Rảnh tay");
    expect(html).toContain("Nghe 0.75×");
    expect(html).toContain('lang="en"');

    const { controller, recorder } = makeHarness();
    expect(controller.getState().handsFree).toBe(true);

    controller.toggleHandsFree();
    expect(controller.getState().handsFree).toBe(false);
    expect(recorder.setAutoStop).toHaveBeenCalledWith(false);
  });

  it("bấm Nghe 0.75× giữa lúc playing, recording và scoring đều hủy tiến trình cũ và không kẹt phase", async () => {
    const { controller, clip, recorder, assessMock, getLastClipOpts, getLastStartOpts } =
      makeHarness();

    // 1) Giữa lúc playing -> bấm 0.75x -> onEnded đưa về idle
    controller.startCurrent();
    expect(controller.getState().phase).toBe("playing");
    controller.handleReplay(0.75);
    expect(clip.play).toHaveBeenLastCalledWith(
      expect.any(String),
      { startMs: 0, endMs: 2500 },
      expect.objectContaining({ playbackRate: 0.75 }),
    );
    getLastClipOpts()?.onEnded?.();
    expect(controller.getState().phase).toBe("idle");

    // 2) Giữa lúc recording -> bấm 0.75x -> cancel recorder, không kẹt recording
    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();
    expect(controller.getState().phase).toBe("recording");

    controller.handleReplay(0.75);
    expect(recorder.cancel).toHaveBeenCalled();
    expect(controller.getState().phase).toBe("playing");
    getLastClipOpts()?.onEnded?.();
    expect(controller.getState().phase).toBe("idle");

    // 3) Giữa lúc scoring -> bấm 0.75x -> abort request đang bay, không kẹt scoring
    let abortedSignal: AbortSignal | undefined;
    assessMock.mockImplementationOnce(
      (_audio, _text, _locale, opts) =>
        new Promise<AssessmentResult>((_resolve, reject) => {
          abortedSignal = opts?.signal;
          opts?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();
    const wav = new Uint8Array([1, 2, 3, 4]);
    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 1000,
      hadSpeech: true,
      stopReason: "silence",
    });
    expect(controller.getState().phase).toBe("scoring");

    controller.handleReplay(0.75);
    expect(abortedSignal?.aborted).toBe(true);
    expect(controller.getState().phase).toBe("playing");
    getLastClipOpts()?.onEnded?.();
    expect(controller.getState().phase).toBe("idle");
  });

  it("visibilitychange sang hidden và dispose hủy đếm ngược, dừng audio và hủy recorder", async () => {
    const { controller, clip, recorder, getLastClipOpts, getLastStartOpts } = makeHarness();

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();
    const wav = new Uint8Array([5, 6, 7]);
    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 1000,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    // Đạt 85 điểm -> bắt đầu đếm ngược 2s
    expect(controller.getState().phase).toBe("result");
    expect(controller.getState().autoCountdownSec).toBe(2);

    controller.handleVisibilityHidden();
    expect(controller.getState().autoCountdownSec).toBeNull();
    expect(clip.stop).toHaveBeenCalled();
    expect(recorder.cancel).toHaveBeenCalled();

    // Tua thời gian 3s không tự nhảy câu vì timer đã bị hủy
    vi.advanceTimersByTime(3000);
    expect(controller.getState().index).toBe(0);

    // Kiểm tra dispose khi đang recording
    controller.handleManualRecord();
    await flushMicrotasks();
    expect(controller.getState().phase).toBe("recording");
    controller.dispose();
    expect(recorder.cancel).toHaveBeenCalled();
    expect(clip.stop).toHaveBeenCalled();
  });

  it("VAD trả no_speech -> không gọi assess, không tăng lượt thử, chuyển phase no_speech", async () => {
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness();

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();

    getLastStartOpts()?.onAutoStop?.({
      wavBytes: new Uint8Array(0),
      blob: new Blob([], { type: "audio/wav" }),
      durationMs: 0,
      hadSpeech: false,
      stopReason: "no_speech",
    });
    await flushMicrotasks();

    expect(assessMock).not.toHaveBeenCalled();
    expect(controller.getState().attempts).toBe(0);
    expect(controller.getState().phase).toBe("no_speech");
  });

  it("lỗi mạng/timeout giữ nguyên WAV và bấm Chấm lại gọi lại assess với đúng WAV đó", async () => {
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness();
    const wav = new Uint8Array([9, 8, 7, 6]);

    assessMock.mockRejectedValueOnce(new ScoringError("timeout", "Quá thời gian chấm phát âm."));
    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();

    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 1000,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    expect(controller.getState().phase).toBe("error");
    expect(controller.getState().savedWavItemKey).toBe(ITEMS[0].key);
    expect(controller.getState().attempts).toBe(0);

    // Bấm Chấm lại -> gọi lại assess với đúng wavBytes cũ
    assessMock.mockResolvedValueOnce(makeResult(82));
    controller.handleRescore();
    await flushMicrotasks();

    expect(assessMock).toHaveBeenCalledTimes(2);
    expect(assessMock.mock.calls[1][0]).toBe(wav);
    expect(controller.getState().phase).toBe("result");
    expect(controller.getState().attempts).toBe(1);
  });

  it("hết hạn mức (quota_exceeded) bật thông báo nhưng vẫn nghe mẫu và ghi âm bình thường", async () => {
    const { controller, clip, recorder, assessMock, getLastClipOpts, getLastStartOpts } =
      makeHarness();

    assessMock.mockRejectedValueOnce(new ScoringError("quota_exceeded", "Hết hạn mức hôm nay."));
    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();
    const wav = new Uint8Array([1, 2, 3]);
    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 1000,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    expect(controller.getState().quotaExceeded).toBe(true);
    expect(controller.getState().phase).toBe("idle");

    // Vẫn nghe lại được
    controller.handleReplay(0.75);
    expect(clip.play).toHaveBeenCalled();

    // Vẫn ghi âm được nhưng không gọi assess thêm nữa
    controller.handleManualRecord();
    await flushMicrotasks();
    expect(recorder.start).toHaveBeenCalled();
    await controller.handleStopRecording();
    expect(assessMock).toHaveBeenCalledTimes(1);
    expect(controller.getState().phase).toBe("idle");
  });

  it("đủ 5 lần thử sẽ khóa không cho thử lại thêm trên cùng mục", async () => {
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness();
    assessMock.mockResolvedValue(makeResult(60)); // < 75 để không tự chuyển câu

    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      controller.startCurrent();
      getLastClipOpts()?.onEnded?.();
      await flushMicrotasks();
      const wav = new Uint8Array([i + 1, 2, 3]);
      getLastStartOpts()?.onAutoStop?.({
        wavBytes: wav,
        blob: new Blob([wav], { type: "audio/wav" }),
        durationMs: 1000,
        hadSpeech: true,
        stopReason: "silence",
      });
      await flushMicrotasks();
    }

    expect(controller.getState().attempts).toBe(MAX_ATTEMPTS);
    expect(controller.getState().phase).toBe("result");

    // Gọi retry hoặc manual record sau lần thứ 5 bị bỏ qua
    controller.handleRetry();
    expect(controller.getState().phase).toBe("result");
    controller.handleManualRecord();
    expect(controller.getState().phase).toBe("result");
  });

  it("lỗi phát audio (onError) thoát khỏi phase playing sang error, không bị kẹt", () => {
    const { controller, getLastClipOpts } = makeHarness();

    controller.startCurrent();
    expect(controller.getState().phase).toBe("playing");

    getLastClipOpts()?.onError?.();
    expect(controller.getState().phase).toBe("error");
    expect(controller.getState().errorMessage).toContain("Không phát được âm thanh mẫu");
  });

  it("theo dõi previousScores, lastAttemptPreviousScore và revoke Blob URL khi chấm lại hoặc chuyển câu", async () => {
    const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValueOnce("blob:wav-1").mockReturnValueOnce("blob:wav-2");
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    try {
      const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness({
        initialPreviousScores: { "s1-full": 68 },
      });

      assessMock.mockResolvedValueOnce(makeResult(72));
      controller.startCurrent();
      getLastClipOpts()?.onEnded?.();
      await flushMicrotasks();
      const wav1 = new Uint8Array([1, 2, 3]);
      getLastStartOpts()?.onAutoStop?.({
        wavBytes: wav1,
        blob: new Blob([wav1], { type: "audio/wav" }),
        durationMs: 900,
        hadSpeech: true,
        stopReason: "silence",
      });
      await flushMicrotasks();

      expect(controller.getState().lastAttemptPreviousScore).toBe(68);
      expect(controller.getState().previousScores["s1-full"]).toBe(72);
      expect(controller.getState().lastWavUrl).toBe("blob:wav-1");

      // Lần 2 trên cùng câu: previous là 72, điểm mới 84 -> revoke blob:wav-1
      assessMock.mockResolvedValueOnce(makeResult(84));
      controller.handleRetry();
      getLastClipOpts()?.onEnded?.();
      await flushMicrotasks();
      const wav2 = new Uint8Array([4, 5, 6]);
      getLastStartOpts()?.onAutoStop?.({
        wavBytes: wav2,
        blob: new Blob([wav2], { type: "audio/wav" }),
        durationMs: 1000,
        hadSpeech: true,
        stopReason: "silence",
      });
      await flushMicrotasks();

      expect(revokeSpy).toHaveBeenCalledWith("blob:wav-1");
      expect(controller.getState().lastAttemptPreviousScore).toBe(72);
      expect(controller.getState().previousScores["s1-full"]).toBe(84);
      expect(controller.getState().lastWavUrl).toBe("blob:wav-2");

      // Chuyển sang câu tiếp -> revoke blob:wav-2
      controller.goNext();
      expect(revokeSpy).toHaveBeenCalledWith("blob:wav-2");
      expect(controller.getState().lastWavUrl).toBeNull();
      expect(controller.getState().lastAttemptPreviousScore).toBeNull();
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });

  it("mở So sánh dừng autoCountdown, lưu lastWavBytes & savedRecordings và đóng khi chuyển câu/thử lại", async () => {
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness();

    const savedPair = {
      first: {
        attemptId: "att-1",
        overall: 88,
        audioUrl: "/media/recordings/u1/att-1.wav?expires=9999&sig=aaa",
        createdAt: "2026-12-19T12:00:00.000Z",
        words: [],
      },
      best: {
        attemptId: "att-1",
        overall: 88,
        audioUrl: "/media/recordings/u1/att-1.wav?expires=9999&sig=aaa",
        createdAt: "2026-12-19T12:00:00.000Z",
        words: [],
      },
    };
    assessMock.mockResolvedValueOnce({ ...makeResult(88), attemptId: "att-1", savedRecordings: savedPair });

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();

    const wav = new Uint8Array([10, 20, 30, 40]);
    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 1200,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    expect(controller.getState().phase).toBe("result");
    expect(controller.getState().autoCountdownSec).toBe(2);
    expect(controller.getState().lastWavBytes).toEqual(wav);
    expect(controller.getState().savedRecordings["s1-full"]).toEqual(savedPair);

    // Mở So sánh -> phải hủy autoCountdown
    controller.openCompare();
    expect(controller.getState().compareOpen).toBe(true);
    expect(controller.getState().autoCountdownSec).toBeNull();

    // Sau 3 giây vẫn ở câu 1 (không bị tự chuyển câu khi đang nghe So sánh)
    vi.advanceTimersByTime(3000);
    expect(controller.getState().index).toBe(0);
    expect(controller.getState().compareOpen).toBe(true);

    // Đóng So sánh
    controller.closeCompare();
    expect(controller.getState().compareOpen).toBe(false);

    // Mở lại rồi chuyển câu -> tự đóng So sánh và xóa lastWavBytes
    controller.openCompare();
    controller.goNext();
    expect(controller.getState().compareOpen).toBe(false);
    expect(controller.getState().lastWavBytes).toBeNull();
  });

  it("chế độ preview không gửi persist khi chấm nhưng vẫn mở được So sánh với bản ghi tạm", async () => {
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness({
      mode: "preview",
    });

    assessMock.mockResolvedValueOnce(makeResult(70));

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();

    const wav = new Uint8Array([7, 8, 9]);
    getLastStartOpts()?.onAutoStop?.({
      wavBytes: wav,
      blob: new Blob([wav], { type: "audio/wav" }),
      durationMs: 900,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    expect(assessMock).toHaveBeenCalledTimes(1);
    const assessOpts = assessMock.mock.calls[0][3];
    expect(assessOpts?.persist).toBeUndefined();
    expect(controller.getState().lastWavBytes).toEqual(wav);

    controller.openCompare();
    expect(controller.getState().compareOpen).toBe(true);
  });

  it("có attemptId ở chế độ học (không có ở preview) và clearCountdown dừng tự chuyển câu khi mở báo chấm sai", async () => {
    vi.useFakeTimers();
    const { controller, assessMock, getLastClipOpts, getLastStartOpts } = makeHarness({
      mode: "learner",
    });

    assessMock.mockResolvedValueOnce({
      ...makeResult(86),
      attemptId: "11111111-1111-4111-8111-111111111111",
    });

    controller.startCurrent();
    getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();

    getLastStartOpts()?.onAutoStop?.({
      wavBytes: new Uint8Array([1, 2, 3]),
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "audio/wav" }),
      durationMs: 1200,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();

    expect(controller.getState().lastResult?.attemptId).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(controller.getState().autoCountdownSec).toBe(2);

    // Giả lập onOpen={controller.clearCountdown} khi bấm "Chấm sai?"
    controller.clearCountdown();
    expect(controller.getState().autoCountdownSec).toBeNull();

    vi.advanceTimersByTime(3000);
    expect(controller.getState().index).toBe(0);

    // Chế độ preview không trả attemptId -> ẩn nút Chấm sai?
    const previewHarness = makeHarness({ mode: "preview" });
    previewHarness.assessMock.mockResolvedValueOnce(makeResult(82));
    previewHarness.controller.startCurrent();
    previewHarness.getLastClipOpts()?.onEnded?.();
    await flushMicrotasks();
    previewHarness.getLastStartOpts()?.onAutoStop?.({
      wavBytes: new Uint8Array([4, 5]),
      blob: new Blob([new Uint8Array([4, 5])], { type: "audio/wav" }),
      durationMs: 1000,
      hadSpeech: true,
      stopReason: "silence",
    });
    await flushMicrotasks();
    expect(previewHarness.controller.getState().lastResult?.attemptId).toBeUndefined();
  });
});
