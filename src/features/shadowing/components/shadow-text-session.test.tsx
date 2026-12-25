import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shadowingCopy } from "../../../content/shadowing";
import type { PlayerLesson, PlayerSegment } from "../../player/controls";
import type { RecordedWav, WavRecorder } from "../../scoring/recorder";
import { ScoringError, type AssessmentResult } from "../../../lib/scoring/types";
import { nextRecommendedSpeed, resolveShadowPassages } from "../passages";
import {
  createShadowTextController,
  ShadowTextSession,
  type ShadowAudioLike,
  type ShadowScoringAdapterLike,
  type ShadowTextState,
} from "./shadow-text-session";

function makeSegment(id: string, startMs: number, endMs: number, text: string): PlayerSegment {
  return {
    id,
    speaker: "A",
    speakerLabel: "Lan",
    startMs,
    endMs,
    text,
    vi: `Dịch ${id}`,
    words: text.split(/\s+/).map((t, idx) => ({
      t,
      s: startMs + idx * 400,
      e: startMs + (idx + 1) * 400,
      stress: false,
      weak: false,
      linkNext: false,
    })),
  };
}

const SEGMENTS: PlayerSegment[] = [
  makeSegment("s1", 0, 9_000, "Good morning everyone."),
  makeSegment("s2", 9_000, 18_000, "Let's review the schedule."),
  makeSegment("s3", 18_000, 36_000, "Please send updates before noon."),
];

const LESSON: PlayerLesson = {
  slug: "daily-standup",
  title: "Daily Standup",
  audioUrl: "/media/lessons/daily-standup/audio.m4a",
  durationMs: 36_000,
  annotated: true,
  segments: SEGMENTS,
};

function makeRecordedWav(): RecordedWav {
  const wavBytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]);
  return {
    wavBytes,
    blob: new Blob([wavBytes], { type: "audio/wav" }),
    durationMs: 18_000,
  };
}

function makeAssessment(overall: number, fluency = overall, prosody = overall): AssessmentResult {
  return {
    provider: "fake",
    referenceText: "Good morning everyone. Let's review the schedule.",
    locale: "en-US",
    overall,
    accuracy: overall,
    fluency,
    completeness: 100,
    prosody,
    words: [
      { index: 0, word: "Good", score: overall, errorType: "none", startMs: 0, endMs: 300, phonemes: [] },
      { index: 1, word: "morning", score: overall, errorType: "none", startMs: 300, endMs: 600, phonemes: [] },
      { index: 2, word: "everyone", score: overall, errorType: "none", startMs: 600, endMs: 900, phonemes: [] },
      { index: 3, word: "Let's", score: overall, errorType: "none", startMs: 900, endMs: 1200, phonemes: [] },
      { index: 4, word: "review", score: overall, errorType: "none", startMs: 1200, endMs: 1500, phonemes: [] },
      { index: 5, word: "the", score: overall, errorType: "none", startMs: 1500, endMs: 1800, phonemes: [] },
      { index: 6, word: "schedule", score: overall, errorType: "none", startMs: 1800, endMs: 2100, phonemes: [] },
    ],
    latencyMs: 220,
    audioSeconds: 18,
  };
}

function makeHarness(overrides?: {
  speakerLocked?: boolean;
  micCheckedGood?: boolean;
  mode?: "learner" | "preview";
  variant?: "text" | "blind";
  peekDurationMs?: number;
}) {
  const passages = resolveShadowPassages(SEGMENTS, [["s1", "s2"], ["s3"]]);
  const recorded = makeRecordedWav();

  const recorder: WavRecorder = {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => recorded),
    cancel: vi.fn(),
    isRecording: vi.fn(() => false),
  };

  const audio: ShadowAudioLike = {
    playFrom: vi.fn(async () => undefined),
    pause: vi.fn(),
    getCurrentTimeMs: vi.fn(() => 0),
  };

  const adapter: ShadowScoringAdapterLike = {
    assess: vi.fn(async () => makeAssessment(82, 84, 80)),
  };

  const playCue = vi.fn();
  const onTrack = vi.fn();
  const onPassedShadowText = vi.fn();
  const states: ShadowTextState[] = [];

  const controller = createShadowTextController({
    lessonSlug: LESSON.slug,
    version: 2,
    mode: overrides?.mode ?? "learner",
    variant: overrides?.variant ?? "text",
    passages,
    speakerLocked: overrides?.speakerLocked ?? false,
    micCheckedGood: overrides?.micCheckedGood ?? true,
    learnerLevel: "B1",
    recorder,
    adapter,
    audio,
    playCue,
    onTrack,
    onPassedShadowText,
    countdownStepMs: 10,
    tailWaitMs: 10,
    peekDurationMs: overrides?.peekDurationMs,
    onStateChange: (s) => states.push(s),
  });

  return {
    controller,
    recorder,
    audio,
    adapter,
    playCue,
    onTrack,
    onPassedShadowText,
    states,
    passages,
  };
}

describe("ShadowTextSession UI & controller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders locked notice when speakerLocked=true and shows headphone checkbox + 0.75× default", () => {
    const lockedHtml = renderToStaticMarkup(
      <ShadowTextSession
        lesson={LESSON}
        version={1}
        mode="learner"
        audioUrl={LESSON.audioUrl}
        speakerLocked={true}
        micCheckedGood={false}
        onExit={() => undefined}
      />,
    );
    expect(lockedHtml).toContain(shadowingCopy.shadowText.speakerLockedTitle);
    expect(lockedHtml).toContain(shadowingCopy.shadowText.recheckMic);

    const readyHtml = renderToStaticMarkup(
      <ShadowTextSession
        lesson={LESSON}
        version={1}
        mode="learner"
        audioUrl={LESSON.audioUrl}
        speakerLocked={false}
        micCheckedGood={true}
        onExit={() => undefined}
      />,
    );
    expect(readyHtml).toContain(shadowingCopy.shadowText.headphoneConfirm);
    expect(readyHtml).toContain(shadowingCopy.shadowText.firstTimeBadge);
    expect(readyHtml).toContain("0.75×");
    expect(readyHtml).toContain("0.9×");
    expect(readyHtml).toContain("1×");
  });

  it("blocks startPassage when speakerLocked=true or headphone is unconfirmed", async () => {
    const locked = makeHarness({ speakerLocked: true, micCheckedGood: true });
    await locked.controller.startPassage();
    expect(locked.controller.getState().phase).toBe("ready");
    expect(locked.recorder.start).not.toHaveBeenCalled();

    const unconfirmed = makeHarness({ speakerLocked: false, micCheckedGood: false });
    await unconfirmed.controller.startPassage();
    expect(unconfirmed.controller.getState().phase).toBe("ready");
    expect(unconfirmed.recorder.start).not.toHaveBeenCalled();
  });

  it("runs countdown -> simultaneous audio + recording -> scoring -> per-sentence results and speed progression 0.75× -> 0.9× -> 1×", async () => {
    const h = makeHarness();

    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startPromise;

    expect(h.playCue).toHaveBeenCalledTimes(3);
    expect(h.recorder.start).toHaveBeenCalledTimes(1);
    expect(h.audio.playFrom).toHaveBeenCalledWith(0, 0.75);
    expect(h.controller.getState().phase).toBe("shadowing");

    const stopPromise = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stopPromise;

    const resultState = h.controller.getState();
    expect(resultState.phase).toBe("result");
    expect(resultState.currentResult?.sentences).toHaveLength(2);
    expect(resultState.currentResult?.sentences[0].segmentId).toBe("s1");
    expect(resultState.currentResult?.sentences[1].segmentId).toBe("s2");
    expect(h.onTrack).toHaveBeenCalledWith(82, "s1");

    expect(h.adapter.assess).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "Good morning everyone. Let's review the schedule.",
      "en-US",
      expect.objectContaining({
        mode: "shadow_text",
        timeoutMs: 15_000,
        persist: expect.objectContaining({
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "shadow_text",
          passageIndex: 0,
          passageSegmentIds: ["s1", "s2"],
          speed: 0.75,
        }),
      }),
    );

    // 0.75× passed -> recommends 0.9×
    const next1 = nextRecommendedSpeed(
      resultState.currentResult!.speed,
      resultState.currentResult!.result.overall,
    );
    expect(next1).toBe(0.9);
    h.controller.upgradeSpeedAndPrepare(next1!);
    expect(h.controller.getState().speed).toBe(0.9);
    expect(h.controller.getState().phase).toBe("ready");

    // Second run at 0.9× with higher fluency/prosody -> delta computed & recommends 1×
    (h.adapter.assess as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeAssessment(86, 90, 85));
    const start2 = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await start2;
    const stop2 = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stop2;

    const state2 = h.controller.getState();
    expect(state2.currentResult?.fluencyDelta).toBe(6);
    expect(state2.currentResult?.prosodyDelta).toBe(5);
    expect(state2.maxPassedSpeed).toBe(0.9);
    expect(nextRecommendedSpeed(0.9, state2.currentResult!.result.overall)).toBe(1);
  });

  it("cancels mid-countdown cleanly without starting recorder or scoring", async () => {
    const h = makeHarness();
    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(12);
    h.controller.cancel();
    await vi.advanceTimersByTimeAsync(40);
    await startPromise;

    expect(h.controller.getState().phase).toBe("ready");
    expect(h.recorder.start).not.toHaveBeenCalled();
    expect(h.recorder.cancel).toHaveBeenCalled();
    expect(h.adapter.assess).not.toHaveBeenCalled();
  });

  it("preserves WAV on network error and succeeds on retryScore without re-recording", async () => {
    const h = makeHarness();
    (h.adapter.assess as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new ScoringError("network", "Mất kết nối"))
      .mockResolvedValueOnce(makeAssessment(79));

    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startPromise;

    const stopPromise = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stopPromise;

    expect(h.controller.getState().phase).toBe("error");
    expect(h.controller.getState().errorMessage).toBe("Mất kết nối");

    await h.controller.retryScore();
    expect(h.controller.getState().phase).toBe("result");
    expect(h.recorder.start).toHaveBeenCalledTimes(1);
    expect(h.adapter.assess).toHaveBeenCalledTimes(2);
  });

  it("handles quota_exceeded gracefully", async () => {
    const h = makeHarness();
    (h.adapter.assess as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ScoringError("quota_exceeded", "Hết hạn mức hôm nay", { status: 429 }),
    );

    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startPromise;

    const stopPromise = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stopPromise;

    expect(h.controller.getState().phase).toBe("quota_exceeded");
    expect(h.controller.getState().quotaExceeded).toBe(true);
  });

  it("cancels mid-shadowing cleanly: pauses audio, cancels recorder, and never scores", async () => {
    const h = makeHarness();
    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startPromise;
    expect(h.controller.getState().phase).toBe("shadowing");

    h.controller.cancel();
    expect(h.controller.getState().phase).toBe("ready");
    expect(h.audio.pause).toHaveBeenCalled();
    expect(h.recorder.cancel).toHaveBeenCalled();
    expect(h.adapter.assess).not.toHaveBeenCalled();
  });

  it("aborts in-flight assess AbortSignal when dispose() is called during scoring", async () => {
    const h = makeHarness();
    let capturedSignal: AbortSignal | undefined;
    let rejectAssess!: (err: unknown) => void;
    (h.adapter.assess as ReturnType<typeof vi.fn>).mockImplementationOnce(
      (_audio, _text, _locale, opts) => {
        capturedSignal = opts?.signal;
        return new Promise((_resolve, reject) => {
          rejectAssess = reject;
        });
      },
    );

    const startPromise = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startPromise;

    const stopPromise = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);

    expect(h.controller.getState().phase).toBe("scoring");
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    const stateCountBeforeDispose = h.states.length;
    h.controller.dispose();
    expect(capturedSignal?.aborted).toBe(true);

    rejectAssess(new DOMException("Aborted", "AbortError"));
    await stopPromise;
    expect(h.states.length).toBe(stateCountBeforeDispose);
  });

  it("sets canRetryScore=false on recorder.start() error and canRetryScore=true on assess() error", async () => {
    const hMicErr = makeHarness();
    (hMicErr.recorder.start as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("Mic permission denied"),
    );

    const pMic = hMicErr.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await pMic;

    expect(hMicErr.controller.getState().phase).toBe("error");
    expect(hMicErr.controller.getState().canRetryScore).toBe(false);

    const hAssessErr = makeHarness();
    (hAssessErr.adapter.assess as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new ScoringError("network", "Mất kết nối"),
    );

    const pStart = hAssessErr.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await pStart;
    const pStop = hAssessErr.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await pStop;

    expect(hAssessErr.controller.getState().phase).toBe("error");
    expect(hAssessErr.controller.getState().canRetryScore).toBe(true);
  });

  it("setSpeakerLocked(true) preserves practicedScores, passageIndex, and speed", async () => {
    const h = makeHarness();

    // Complete passage 0 at 0.75× and upgrade to 0.9× on passage 1
    const start1 = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await start1;
    const stop1 = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stop1;

    h.controller.setSpeed(0.9);
    h.controller.selectPassage(1);

    h.controller.setSpeakerLocked(true);
    const afterLock = h.controller.getState();
    expect(afterLock.practicedScores).toEqual({ 0: 82 });
    expect(afterLock.passageIndex).toBe(1);
    expect(afterLock.speed).toBe(0.9);

    // Locked controller must refuse starting a new passage
    await h.controller.startPassage();
    expect(h.controller.getState().phase).toBe("ready");
    expect(h.recorder.start).toHaveBeenCalledTimes(1);
  });

  it("variant=blind: hides transcript by default, peeks for exactly 3s without double-counting, and sends mode=shadow_blind with peekCount", async () => {
    const blindHtml = renderToStaticMarkup(
      <ShadowTextSession
        lesson={LESSON}
        version={1}
        mode="learner"
        variant="blind"
        audioUrl={LESSON.audioUrl}
        speakerLocked={false}
        micCheckedGood={true}
        onExit={() => undefined}
      />,
    );
    expect(blindHtml).toContain(shadowingCopy.shadowBlind.title);
    expect(blindHtml).toContain(shadowingCopy.shadowBlind.hiddenTitle);
    expect(blindHtml).toContain(shadowingCopy.shadowBlind.peekBadge(0));
    expect(blindHtml).not.toContain("Good morning everyone.");

    const h = makeHarness({ variant: "blind", peekDurationMs: 3_000 });

    // triggerPeek ignored outside shadowing phase
    h.controller.triggerPeek();
    expect(h.controller.getState().isPeeking).toBe(false);
    expect(h.controller.getState().peekCount).toBe(0);

    const startP = h.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await startP;
    expect(h.controller.getState().phase).toBe("shadowing");

    // First peek: opens for 3s, counts down 3 -> 2 -> 1 -> 0 (hidden)
    h.controller.triggerPeek();
    expect(h.controller.getState().isPeeking).toBe(true);
    expect(h.controller.getState().peekRemainingSec).toBe(3);
    expect(h.controller.getState().peekCount).toBe(1);

    // Calling triggerPeek again during 3s window must not double-count
    h.controller.triggerPeek();
    expect(h.controller.getState().peekCount).toBe(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.controller.getState().isPeeking).toBe(true);
    expect(h.controller.getState().peekRemainingSec).toBe(2);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.controller.getState().isPeeking).toBe(true);
    expect(h.controller.getState().peekRemainingSec).toBe(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.controller.getState().isPeeking).toBe(false);
    expect(h.controller.getState().peekRemainingSec).toBe(0);

    // Second peek allowed after 3s ends
    h.controller.triggerPeek();
    expect(h.controller.getState().peekCount).toBe(2);
    expect(h.controller.getState().totalPeeks).toBe(2);

    const stopP = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stopP;

    expect(h.controller.getState().isPeeking).toBe(false);
    expect(h.controller.getState().currentResult?.peekCount).toBe(2);
    expect(h.adapter.assess).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "Good morning everyone. Let's review the schedule.",
      "en-US",
      expect.objectContaining({
        mode: "shadow_blind",
        persist: expect.objectContaining({
          mode: "shadow_blind",
          peekCount: 2,
        }),
      }),
    );
  });

  it("variant=blind: cancel() and dispose() clear peek timer cleanly without late state emissions", async () => {
    const hCancel = makeHarness({ variant: "blind", peekDurationMs: 3_000 });
    const start1 = hCancel.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await start1;

    hCancel.controller.triggerPeek();
    expect(hCancel.controller.getState().isPeeking).toBe(true);
    hCancel.controller.cancel();
    expect(hCancel.controller.getState().isPeeking).toBe(false);
    const statesAfterCancel = hCancel.states.length;

    await vi.advanceTimersByTimeAsync(5_000);
    expect(hCancel.states.length).toBe(statesAfterCancel);

    const hDispose = makeHarness({ variant: "blind", peekDurationMs: 3_000 });
    const start2 = hDispose.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await start2;

    hDispose.controller.triggerPeek();
    hDispose.controller.dispose();
    const statesAfterDispose = hDispose.states.length;

    await vi.advanceTimersByTimeAsync(5_000);
    expect(hDispose.states.length).toBe(statesAfterDispose);
  });

  it("variant=text: invokes onPassedShadowText only when overall >= 75", async () => {
    const hFail = makeHarness({ variant: "text" });
    (hFail.adapter.assess as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeAssessment(70));
    const s1 = hFail.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await s1;
    const e1 = hFail.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await e1;
    expect(hFail.onPassedShadowText).not.toHaveBeenCalled();

    const hPass = makeHarness({ variant: "text" });
    (hPass.adapter.assess as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeAssessment(78));
    const s2 = hPass.controller.startPassage();
    await vi.advanceTimersByTimeAsync(35);
    await s2;
    const e2 = hPass.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await e2;
    expect(hPass.onPassedShadowText).toHaveBeenCalledTimes(1);
  });
});
