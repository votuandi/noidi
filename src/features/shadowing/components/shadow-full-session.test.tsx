import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shadowingCopy } from "../../../content/shadowing";
import type { PlayerLesson, PlayerSegment } from "../../player/controls";
import type { RecordedWav, WavRecorder } from "../../scoring/recorder";
import type { AssessmentResult, ShadowFullHistory } from "../../../lib/scoring/types";
import {
  createShadowFullController,
  ShadowFullSession,
  type ShadowFullAudioLike,
  type ShadowFullScoringAdapterLike,
  type ShadowFullState,
} from "./shadow-full-session";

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
  makeSegment("s1", 0, 15_000, "Good morning everyone."),
  makeSegment("s2", 15_000, 35_000, "Let's review the schedule."),
  makeSegment("s3", 35_000, 60_000, "Please send updates before noon."),
];

const LESSON: PlayerLesson = {
  slug: "daily-standup",
  title: "Daily Standup",
  audioUrl: "/media/lessons/daily-standup/audio.m4a",
  durationMs: 60_000,
  annotated: true,
  segments: SEGMENTS,
};

function makeRecordedWav(): RecordedWav {
  const wavBytes = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0]);
  return {
    wavBytes,
    blob: new Blob([wavBytes], { type: "audio/wav" }),
    durationMs: 60_000,
  };
}

function makeAssessment(overall: number): AssessmentResult {
  return {
    provider: "fake",
    referenceText: "Good morning everyone. Let's review the schedule. Please send updates before noon.",
    locale: "en-US",
    overall,
    accuracy: overall,
    fluency: overall,
    completeness: 100,
    prosody: overall,
    words: [
      { index: 0, word: "Good", score: overall, errorType: "none", startMs: 0, endMs: 300, phonemes: [] },
      { index: 1, word: "morning", score: overall, errorType: "none", startMs: 300, endMs: 600, phonemes: [] },
      { index: 2, word: "everyone", score: overall, errorType: "none", startMs: 600, endMs: 900, phonemes: [] },
      { index: 3, word: "Let's", score: overall, errorType: "none", startMs: 900, endMs: 1200, phonemes: [] },
      { index: 4, word: "review", score: overall, errorType: "none", startMs: 1200, endMs: 1500, phonemes: [] },
      { index: 5, word: "the", score: overall, errorType: "none", startMs: 1500, endMs: 1800, phonemes: [] },
      { index: 6, word: "schedule", score: overall, errorType: "none", startMs: 1800, endMs: 2100, phonemes: [] },
      { index: 7, word: "Please", score: overall, errorType: "none", startMs: 2100, endMs: 2400, phonemes: [] },
      { index: 8, word: "send", score: overall, errorType: "none", startMs: 2400, endMs: 2700, phonemes: [] },
      { index: 9, word: "updates", score: overall, errorType: "none", startMs: 2700, endMs: 3000, phonemes: [] },
      { index: 10, word: "before", score: overall, errorType: "none", startMs: 3000, endMs: 3300, phonemes: [] },
      { index: 11, word: "noon", score: overall, errorType: "none", startMs: 3300, endMs: 3600, phonemes: [] },
    ],
    latencyMs: 350,
    audioSeconds: 60,
  };
}

function makeHarness(overrides?: {
  speakerLocked?: boolean;
  micCheckedGood?: boolean;
  mode?: "learner" | "preview";
  initialHistory?: ShadowFullHistory | null;
}) {
  const recorded = makeRecordedWav();

  const recorder: WavRecorder = {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => recorded),
    cancel: vi.fn(),
    isRecording: vi.fn(() => false),
  };

  const audio: ShadowFullAudioLike = {
    playFrom: vi.fn(async () => undefined),
    pause: vi.fn(),
    getCurrentTimeMs: vi.fn(() => 0),
  };

  const adapter: ShadowFullScoringAdapterLike = {
    assess: vi.fn(async () => makeAssessment(76)),
  };

  const playCue = vi.fn();
  const onTrack = vi.fn();
  const onHistoryChange = vi.fn();
  const states: ShadowFullState[] = [];

  const controller = createShadowFullController({
    lessonSlug: LESSON.slug,
    version: 2,
    mode: overrides?.mode ?? "learner",
    segments: SEGMENTS,
    speakerLocked: overrides?.speakerLocked ?? false,
    micCheckedGood: overrides?.micCheckedGood ?? true,
    learnerLevel: "B1",
    initialHistory: overrides?.initialHistory ?? null,
    recorder,
    adapter,
    audio,
    playCue,
    onTrack,
    onHistoryChange,
    countdownStepMs: 10,
    tailWaitMs: 10,
    onStateChange: (s) => states.push(s),
  });

  return { controller, recorder, audio, adapter, playCue, onTrack, onHistoryChange, states };
}

describe("ShadowFullSession UI & controller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders speaker locked notice and 1× badge + history hint when unlocked", () => {
    const lockedHtml = renderToStaticMarkup(
      <ShadowFullSession
        lesson={LESSON}
        version={1}
        mode="learner"
        audioUrl={LESSON.audioUrl}
        speakerLocked={true}
        micCheckedGood={false}
        onExit={() => undefined}
      />,
    );
    expect(lockedHtml).toContain(shadowingCopy.shadowFull.speakerLockedTitle);

    const readyHtml = renderToStaticMarkup(
      <ShadowFullSession
        lesson={LESSON}
        version={1}
        mode="learner"
        audioUrl={LESSON.audioUrl}
        speakerLocked={false}
        micCheckedGood={true}
        initialHistory={{ firstScore: 70, bestScore: 84, latestScore: 80, attemptCount: 3 }}
        onExit={() => undefined}
      />,
    );
    expect(readyHtml).toContain(shadowingCopy.shadowFull.speedBadge);
    expect(readyHtml).toContain(shadowingCopy.shadowFull.startFull);
    expect(readyHtml).toContain(shadowingCopy.shadowFull.historyHint(70, 84, 3));
  });

  it("blocks startFull when speakerLocked=true or headphone unconfirmed", async () => {
    const locked = makeHarness({ speakerLocked: true, micCheckedGood: true });
    await locked.controller.startFull();
    expect(locked.controller.getState().phase).toBe("ready");
    expect(locked.recorder.start).not.toHaveBeenCalled();

    const unconfirmed = makeHarness({ speakerLocked: false, micCheckedGood: false });
    await unconfirmed.controller.startFull();
    expect(unconfirmed.controller.getState().phase).toBe("ready");
    expect(unconfirmed.recorder.start).not.toHaveBeenCalled();
  });

  it("runs full lesson at fixed 1×, sends 1 shadow_passage request, and tracks first/best + new record across consecutive runs", async () => {
    const h = makeHarness();

    // Attempt 1 (first ever -> attemptCount=1, isNewBest=false)
    const start1 = h.controller.startFull();
    await vi.advanceTimersByTimeAsync(35);
    await start1;

    expect(h.audio.playFrom).toHaveBeenCalledWith(0, 1);
    expect(h.controller.getState().phase).toBe("shadowing");

    const stop1 = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stop1;

    expect(h.adapter.assess).toHaveBeenCalledTimes(1);
    expect(h.adapter.assess).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "Good morning everyone. Let's review the schedule. Please send updates before noon.",
      "en-US",
      expect.objectContaining({
        mode: "shadow_passage",
        timeoutMs: 30_000,
        persist: expect.objectContaining({
          lessonSlug: "daily-standup",
          segmentId: "s1",
          mode: "shadow_passage",
          passageSegmentIds: ["s1", "s2", "s3"],
          speed: 1,
        }),
      }),
    );

    const state1 = h.controller.getState();
    expect(state1.phase).toBe("result");
    expect(state1.currentResult?.sentences).toHaveLength(3);
    expect(state1.currentResult?.comparison).toEqual({
      firstScore: 76,
      bestScore: 76,
      previousBestScore: null,
      attemptCount: 1,
      deltaFromFirst: 0,
      deltaFromBest: 0,
      isNewBest: false,
    });
    expect(h.onTrack).toHaveBeenCalledWith(76, "s1");

    // Attempt 2 in same session with higher score -> new best!
    (h.adapter.assess as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeAssessment(86));
    h.controller.repeatFull();
    const start2 = h.controller.startFull();
    await vi.advanceTimersByTimeAsync(35);
    await start2;
    const stop2 = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await stop2;

    const state2 = h.controller.getState();
    expect(state2.currentResult?.comparison).toEqual({
      firstScore: 76,
      bestScore: 86,
      previousBestScore: 76,
      attemptCount: 2,
      deltaFromFirst: 10,
      deltaFromBest: 10,
      isNewBest: true,
    });
    expect(h.onHistoryChange).toHaveBeenLastCalledWith({
      firstScore: 76,
      bestScore: 86,
      latestScore: 86,
      attemptCount: 2,
    });
  });

  it("compares against initialHistory loaded from DB", async () => {
    const h = makeHarness({
      initialHistory: { firstScore: 68, bestScore: 82, latestScore: 79, attemptCount: 2 },
    });
    (h.adapter.assess as ReturnType<typeof vi.fn>).mockResolvedValueOnce(makeAssessment(80));

    const s = h.controller.startFull();
    await vi.advanceTimersByTimeAsync(35);
    await s;
    const e = h.controller.stopAndScore();
    await vi.advanceTimersByTimeAsync(15);
    await e;

    expect(h.controller.getState().currentResult?.comparison).toEqual({
      firstScore: 68,
      bestScore: 82,
      previousBestScore: 82,
      attemptCount: 3,
      deltaFromFirst: 12,
      deltaFromBest: -2,
      isNewBest: false,
    });
  });
});
