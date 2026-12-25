"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Headphones,
  Loader2,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/button";
import { shadowingCopy } from "../../../content/shadowing";
import { StateNotice } from "../../admin/components/state-notice";
import type { PlayerLesson, PlayerSegment } from "../../player/controls";
import {
  classifyWordByThreshold,
  resolveClientThresholds,
  type WordVisualStatus,
} from "../../scoring/feedback";
import { createWavRecorder, type RecordedWav, type WavRecorder } from "../../scoring/recorder";
import { track } from "../../../lib/analytics/track";
import { createClientScoringAdapter } from "../../../lib/scoring/client";
import type { CefrLevel, SpeechColorThresholds } from "../../../lib/scoring/thresholds";
import {
  ScoringError,
  type AssessOptions,
  type AssessmentResult,
  type ShadowFullComparison,
  type ShadowFullHistory,
} from "../../../lib/scoring/types";
import { playTurnCue } from "../cue";
import {
  formatPassageTime,
  SHADOW_PASS_SCORE,
  splitPassageAssessmentBySentence,
  summarizeShadowFullComparison,
  type SentenceAssessment,
} from "../passages";

const textCopy = shadowingCopy.shadowText;
const copy = shadowingCopy.shadowFull;
const repeatWordLabels = shadowingCopy.repeat.feedback.wordStatusLabels;

export type ShadowFullPhase =
  | "ready"
  | "countdown"
  | "shadowing"
  | "scoring"
  | "result"
  | "error"
  | "quota_exceeded";

export interface ShadowFullAudioLike {
  playFrom(startMs: number, speed: 1): Promise<void>;
  pause(): void;
  getCurrentTimeMs(): number;
}

export interface ShadowFullScoringAdapterLike {
  assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale?: string,
    options?: AssessOptions,
  ): Promise<AssessmentResult>;
}

export interface ShadowFullResultSnapshot {
  result: AssessmentResult;
  sentences: SentenceAssessment[];
  comparison: ShadowFullComparison;
}

export interface ShadowFullState {
  phase: ShadowFullPhase;
  headphoneConfirmed: boolean;
  countdownValue: number;
  errorMessage: string | null;
  canRetryScore: boolean;
  quotaExceeded: boolean;
  history: ShadowFullHistory | null;
  currentResult: ShadowFullResultSnapshot | null;
}

export interface ShadowFullController {
  getState(): ShadowFullState;
  setSpeakerLocked(locked: boolean): void;
  setHeadphoneConfirmed(confirmed: boolean): void;
  startFull(): Promise<void>;
  stopAndScore(): Promise<void>;
  retryScore(): Promise<void>;
  repeatFull(): void;
  cancel(): void;
  dispose(): void;
  handleAudioEnded(): void;
}

export interface ShadowFullControllerDeps {
  lessonSlug: string;
  version: number | null;
  mode: "learner" | "preview";
  segments: readonly PlayerSegment[];
  speakerLocked: boolean;
  micCheckedGood: boolean;
  learnerLevel: CefrLevel | null;
  initialHistory: ShadowFullHistory | null;
  recorder: WavRecorder;
  adapter: ShadowFullScoringAdapterLike;
  audio: ShadowFullAudioLike;
  playCue?: () => void;
  onTrack?: (score: number, segmentId: string) => void;
  onHistoryChange?: (history: ShadowFullHistory) => void;
  onStateChange?: (state: ShadowFullState) => void;
  countdownStepMs?: number;
  tailWaitMs?: number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

const TAIL_WAIT_MS = 450;
const COUNTDOWN_STEP_MS = 1_000;

export function createShadowFullController(
  deps: ShadowFullControllerDeps,
): ShadowFullController {
  const setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
  const countdownStepMs = deps.countdownStepMs ?? COUNTDOWN_STEP_MS;
  const tailWaitMs = deps.tailWaitMs ?? TAIL_WAIT_MS;
  const playCue = deps.playCue ?? (() => void playTurnCue());

  let disposed = false;
  let speakerLocked = deps.speakerLocked;
  let runToken = 0;
  let activeTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveActiveWait: ((ok: boolean) => void) | null = null;
  let activeAbortController: AbortController | null = null;
  let pendingWav: RecordedWav | null = null;
  let stoppingForScore = false;

  const fullText = deps.segments
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join(" ");
  const segmentIds = deps.segments.map((s) => s.id);
  const startMs = deps.segments[0]?.startMs ?? 0;

  let state: ShadowFullState = {
    phase: "ready",
    headphoneConfirmed: deps.micCheckedGood,
    countdownValue: 3,
    errorMessage: null,
    canRetryScore: false,
    quotaExceeded: false,
    history: deps.initialHistory,
    currentResult: null,
  };

  function emit(patch: Partial<ShadowFullState>) {
    if (disposed) return;
    state = { ...state, ...patch };
    deps.onStateChange?.(state);
  }

  function clearActiveTimer() {
    if (activeTimer !== null) {
      clearTimeoutFn(activeTimer);
      activeTimer = null;
    }
    if (resolveActiveWait !== null) {
      const done = resolveActiveWait;
      resolveActiveWait = null;
      done(false);
    }
  }

  function waitMs(ms: number, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      clearActiveTimer();
      resolveActiveWait = resolve;
      activeTimer = setTimeoutFn(() => {
        activeTimer = null;
        resolveActiveWait = null;
        resolve(!disposed && token === runToken);
      }, ms);
    });
  }

  function stopHardware() {
    clearActiveTimer();
    if (activeAbortController !== null) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    stoppingForScore = false;
    deps.audio.pause();
    deps.recorder.cancel();
  }

  async function scoreWav(wav: RecordedWav, token: number): Promise<void> {
    if (deps.segments.length === 0) return;
    if (activeAbortController !== null) {
      activeAbortController.abort();
    }
    const abortController = new AbortController();
    activeAbortController = abortController;
    emit({ phase: "scoring", errorMessage: null, canRetryScore: false });

    try {
      const result = await deps.adapter.assess(wav.wavBytes, fullText, "en-US", {
        mode: "shadow_passage",
        timeoutMs: 30_000,
        signal: abortController.signal,
        level: deps.learnerLevel ?? "default",
        persist:
          deps.mode === "learner"
            ? {
                lessonSlug: deps.lessonSlug,
                segmentId: segmentIds[0],
                mode: "shadow_passage",
                passageSegmentIds: segmentIds,
                speed: 1,
              }
            : undefined,
      });

      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      if (disposed || token !== runToken || abortController.signal.aborted) return;

      const sentences = splitPassageAssessmentBySentence(deps.segments, result);
      const comparison =
        result.shadowFullComparison ??
        summarizeShadowFullComparison(state.history, result.overall);
      const nextHistory: ShadowFullHistory = {
        firstScore: comparison.firstScore,
        bestScore: comparison.bestScore,
        latestScore: Math.round(result.overall * 10) / 10,
        attemptCount: comparison.attemptCount,
      };

      pendingWav = null;

      if (deps.mode === "learner") {
        deps.onTrack?.(result.overall, segmentIds[0]);
      }
      deps.onHistoryChange?.(nextHistory);

      emit({
        phase: "result",
        errorMessage: null,
        canRetryScore: false,
        history: nextHistory,
        currentResult: {
          result,
          sentences,
          comparison,
        },
      });
    } catch (err) {
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      if (disposed || token !== runToken || abortController.signal.aborted) return;
      if (err instanceof ScoringError && err.code === "quota_exceeded") {
        pendingWav = null;
        emit({
          phase: "quota_exceeded",
          quotaExceeded: true,
          canRetryScore: false,
          errorMessage: err.message || textCopy.quotaNotice,
        });
        return;
      }
      emit({
        phase: "error",
        canRetryScore: pendingWav !== null,
        errorMessage: err instanceof Error && err.message ? err.message : textCopy.errors.score,
      });
    }
  }

  async function finishShadowingAndScore(): Promise<void> {
    if (state.phase !== "shadowing" || stoppingForScore) return;
    stoppingForScore = true;
    const token = runToken;

    deps.audio.pause();
    const stillActive = await waitMs(tailWaitMs, token);
    if (!stillActive) return;

    let recorded: RecordedWav;
    try {
      recorded = await deps.recorder.stop();
    } catch {
      if (disposed || token !== runToken) return;
      stoppingForScore = false;
      pendingWav = null;
      emit({ phase: "error", canRetryScore: false, errorMessage: textCopy.errors.mic });
      return;
    }

    stoppingForScore = false;
    if (disposed || token !== runToken) return;
    pendingWav = recorded;
    await scoreWav(recorded, token);
  }

  function cancelRun() {
    runToken += 1;
    stopHardware();
    pendingWav = null;
    emit({
      phase: state.quotaExceeded ? "quota_exceeded" : "ready",
      errorMessage: null,
      canRetryScore: false,
    });
  }

  return {
    getState() {
      return state;
    },

    setSpeakerLocked(locked: boolean) {
      speakerLocked = locked;
      if (
        locked &&
        (state.phase === "countdown" || state.phase === "shadowing" || state.phase === "scoring")
      ) {
        cancelRun();
      }
    },

    setHeadphoneConfirmed(confirmed: boolean) {
      emit({ headphoneConfirmed: confirmed });
    },

    async startFull(): Promise<void> {
      if (speakerLocked || !state.headphoneConfirmed || deps.segments.length === 0) return;

      runToken += 1;
      const token = runToken;
      stopHardware();
      pendingWav = null;

      for (const step of [3, 2, 1]) {
        if (disposed || token !== runToken) return;
        emit({
          phase: "countdown",
          countdownValue: step,
          errorMessage: null,
          canRetryScore: false,
          currentResult: null,
        });
        playCue();
        const ok = await waitMs(countdownStepMs, token);
        if (!ok) return;
      }

      if (disposed || token !== runToken) return;

      try {
        await deps.recorder.start();
      } catch {
        if (disposed || token !== runToken) return;
        emit({ phase: "error", canRetryScore: false, errorMessage: textCopy.errors.mic });
        return;
      }

      if (disposed || token !== runToken) {
        deps.recorder.cancel();
        return;
      }

      try {
        await deps.audio.playFrom(startMs, 1);
      } catch {
        deps.recorder.cancel();
        if (disposed || token !== runToken) return;
        emit({ phase: "error", canRetryScore: false, errorMessage: textCopy.errors.audio });
        return;
      }

      if (disposed || token !== runToken) {
        stopHardware();
        return;
      }

      emit({ phase: "shadowing" });
    },

    async stopAndScore(): Promise<void> {
      await finishShadowingAndScore();
    },

    handleAudioEnded() {
      if (state.phase === "shadowing") {
        void finishShadowingAndScore();
      }
    },

    async retryScore(): Promise<void> {
      if (!pendingWav) return;
      runToken += 1;
      const token = runToken;
      await scoreWav(pendingWav, token);
    },

    repeatFull() {
      runToken += 1;
      stopHardware();
      pendingWav = null;
      emit({
        phase: "ready",
        errorMessage: null,
        canRetryScore: false,
        currentResult: null,
      });
    },

    cancel() {
      cancelRun();
    },

    dispose() {
      disposed = true;
      runToken += 1;
      stopHardware();
      pendingWav = null;
    },
  };
}

function wordStatusClasses(status: WordVisualStatus): string {
  switch (status) {
    case "good":
      return "bg-good/10 text-good";
    case "warn":
      return "bg-warn/10 text-warn";
    case "bad":
    case "omission":
      return "bg-bad/10 text-bad";
    case "insertion":
      return "bg-mist text-ink-soft";
  }
}

function WordStatusIcon({ status }: { status: WordVisualStatus }) {
  switch (status) {
    case "good":
      return <Check className="size-3.5 shrink-0" aria-hidden />;
    case "warn":
      return <AlertTriangle className="size-3.5 shrink-0" aria-hidden />;
    case "bad":
      return <X className="size-3.5 shrink-0" aria-hidden />;
    case "omission":
      return <Minus className="size-3.5 shrink-0" aria-hidden />;
    case "insertion":
      return <Plus className="size-3.5 shrink-0" aria-hidden />;
  }
}

export function ShadowFullSession({
  lesson,
  version,
  mode,
  audioUrl,
  speakerLocked,
  micCheckedGood,
  learnerLevel = null,
  speechThresholds,
  initialHistory = null,
  onHistoryChange,
  onExit,
  onRecheckMic,
}: {
  lesson: PlayerLesson;
  version: number | null;
  mode: "learner" | "preview";
  audioUrl: string | null;
  speakerLocked: boolean;
  micCheckedGood: boolean;
  learnerLevel?: CefrLevel | null;
  speechThresholds?: SpeechColorThresholds;
  initialHistory?: ShadowFullHistory | null;
  onHistoryChange?: (history: ShadowFullHistory) => void;
  onExit: () => void;
  onRecheckMic?: () => void;
}) {
  const segments = lesson.segments;
  const startMs = segments[0]?.startMs ?? 0;
  const endMs = segments[segments.length - 1]?.endMs ?? lesson.durationMs;
  const durationMs = Math.max(0, endMs - startMs);

  const { threshold } = useMemo(
    () => resolveClientThresholds(speechThresholds, learnerLevel),
    [speechThresholds, learnerLevel],
  );
  const reduced = useReducedMotion();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const controllerRef = useRef<ShadowFullController | null>(null);
  const initialSpeakerLockedRef = useRef(speakerLocked);
  const initialMicCheckedGoodRef = useRef(micCheckedGood);
  const initialHistoryRef = useRef(initialHistory);
  const onHistoryChangeRef = useRef(onHistoryChange);
  useEffect(() => {
    onHistoryChangeRef.current = onHistoryChange;
  }, [onHistoryChange]);

  const liveProgressRef = useRef<{ currentSentenceIndex: number; progressPct: number }>({
    currentSentenceIndex: 0,
    progressPct: 0,
  });
  const [liveProgress, setLiveProgress] = useState<{
    currentSentenceIndex: number;
    progressPct: number;
  }>({ currentSentenceIndex: 0, progressPct: 0 });
  const [listeningNoScore, setListeningNoScore] = useState(false);

  const [sessionState, setSessionState] = useState<ShadowFullState>(() => ({
    phase: "ready",
    headphoneConfirmed: micCheckedGood,
    countdownValue: 3,
    errorMessage: null,
    canRetryScore: false,
    quotaExceeded: false,
    history: initialHistory,
    currentResult: null,
  }));

  useEffect(() => {
    const recorder = createWavRecorder();
    const adapter = createClientScoringAdapter();

    const audioBridge: ShadowFullAudioLike = {
      async playFrom(fromMs: number, speed: 1) {
        const el = audioRef.current;
        if (!el) throw new Error(textCopy.errors.audio);
        el.currentTime = fromMs / 1000;
        el.playbackRate = speed;
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        await el.play();
      },
      pause() {
        audioRef.current?.pause();
      },
      getCurrentTimeMs() {
        return Math.round((audioRef.current?.currentTime ?? 0) * 1000);
      },
    };

    const controller = createShadowFullController({
      lessonSlug: lesson.slug,
      version,
      mode,
      segments,
      speakerLocked: initialSpeakerLockedRef.current,
      micCheckedGood: initialMicCheckedGoodRef.current,
      learnerLevel,
      initialHistory: initialHistoryRef.current,
      recorder,
      adapter,
      audio: audioBridge,
      onTrack: (score) => {
        if (version === null) return;
        track("sentence_recorded", {
          lesson_slug: lesson.slug,
          lesson_version: version,
          mode: "shadow_passage",
          score,
        });
      },
      onHistoryChange: (nextHistory) => {
        onHistoryChangeRef.current?.(nextHistory);
      },
      onStateChange: (next) => {
        setSessionState(next);
      },
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [lesson.slug, version, mode, segments, learnerLevel]);

  const effectiveListeningNoScore = !speakerLocked && listeningNoScore;

  useEffect(() => {
    initialSpeakerLockedRef.current = speakerLocked;
    controllerRef.current?.setSpeakerLocked(speakerLocked);
    if (speakerLocked) {
      audioRef.current?.pause();
    }
  }, [speakerLocked]);

  useEffect(() => {
    initialMicCheckedGoodRef.current = micCheckedGood;
    if (
      micCheckedGood &&
      controllerRef.current &&
      !controllerRef.current.getState().headphoneConfirmed
    ) {
      controllerRef.current.setHeadphoneConfirmed(true);
    }
  }, [micCheckedGood]);

  useEffect(() => {
    if ((sessionState.phase !== "shadowing" && !effectiveListeningNoScore) || segments.length === 0) {
      liveProgressRef.current = { currentSentenceIndex: 0, progressPct: 0 };
      return;
    }

    let rafId = 0;
    const tick = () => {
      const el = audioRef.current;
      if (!el) return;
      const nowMs = Math.round(el.currentTime * 1000);

      let sentenceIdx = segments.findIndex((s) => nowMs >= s.startMs && nowMs <= s.endMs);
      if (sentenceIdx === -1) {
        sentenceIdx = segments.reduce(
          (best, s, idx) => (nowMs >= s.startMs ? idx : best),
          0,
        );
      }

      const progressPct =
        durationMs > 0
          ? Math.max(0, Math.min(100, Math.round(((nowMs - startMs) / durationMs) * 100)))
          : 0;

      const prev = liveProgressRef.current;
      if (prev.currentSentenceIndex !== sentenceIdx || prev.progressPct !== progressPct) {
        const next = { currentSentenceIndex: sentenceIdx, progressPct };
        liveProgressRef.current = next;
        setLiveProgress(next);
      }

      if (nowMs >= endMs) {
        if (effectiveListeningNoScore) {
          el.pause();
          setListeningNoScore(false);
        } else {
          void controllerRef.current?.stopAndScore();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sessionState.phase, effectiveListeningNoScore, segments, startMs, endMs, durationMs]);

  if (segments.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Button tone="mist" className="min-h-11 px-4 text-sm" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden />
            {copy.back}
          </Button>
        </div>
        <StateNotice>{copy.emptyLesson}</StateNotice>
      </div>
    );
  }

  const isLivePlayback = sessionState.phase === "shadowing" || effectiveListeningNoScore;
  const progressPct = isLivePlayback ? liveProgress.progressPct : 0;
  const activeSentenceNumber = isLivePlayback ? liveProgress.currentSentenceIndex + 1 : 1;

  const canStart =
    !speakerLocked &&
    sessionState.headphoneConfirmed &&
    audioUrl !== null &&
    sessionState.phase !== "countdown" &&
    sessionState.phase !== "shadowing" &&
    sessionState.phase !== "scoring";

  async function toggleListenWithoutScore() {
    const el = audioRef.current;
    if (!el || speakerLocked) return;
    if (effectiveListeningNoScore) {
      el.pause();
      setListeningNoScore(false);
      return;
    }
    el.currentTime = startMs / 1000;
    el.playbackRate = 1;
    (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    try {
      await el.play();
      setListeningNoScore(true);
    } catch {
      setListeningNoScore(false);
    }
  }

  const transition = reduced ? { duration: 0.2 } : { duration: 0.2 };

  return (
    <div className="flex flex-col gap-5">
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          className="hidden"
          onPause={() => {
            if (listeningNoScore) setListeningNoScore(false);
          }}
          onEnded={() => {
            if (effectiveListeningNoScore) {
              setListeningNoScore(false);
            } else {
              controllerRef.current?.handleAudioEnded();
            }
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          tone="mist"
          className="min-h-11 px-4 text-sm"
          onClick={() => {
            controllerRef.current?.cancel();
            setListeningNoScore(false);
            onExit();
          }}
        >
          <ArrowLeft className="size-4" aria-hidden />
          {copy.back}
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink tabular-nums">
          <span className="font-display text-xl font-bold text-ink">{copy.title}</span>
          <span className="rounded-full bg-azure/10 px-3 py-1 text-xs font-semibold text-azure">
            {copy.speedBadge}
          </span>
        </div>
      </div>

      {mode === "preview" ? <StateNotice>{textCopy.previewNotice}</StateNotice> : null}

      {speakerLocked ? (
        <StateNotice
          tone="error"
          action={
            <Button
              tone="blue"
              className="min-h-11"
              onClick={() => {
                controllerRef.current?.cancel();
                if (onRecheckMic) onRecheckMic();
                else onExit();
              }}
            >
              <Lock className="size-4" aria-hidden />
              {textCopy.recheckMic}
            </Button>
          }
        >
          <p className="font-semibold text-ink">{copy.speakerLockedTitle}</p>
          <p className="mt-1 text-sm text-ink-soft">{textCopy.speakerLockedBody}</p>
        </StateNotice>
      ) : null}

      {/* Control card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4 sm:p-6">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            checked={sessionState.headphoneConfirmed}
            disabled={
              speakerLocked ||
              sessionState.phase === "countdown" ||
              sessionState.phase === "shadowing" ||
              sessionState.phase === "scoring"
            }
            onChange={(e) => controllerRef.current?.setHeadphoneConfirmed(e.target.checked)}
            className="size-5 rounded border-ink/30 text-azure focus:ring-azure"
          />
          <Headphones className="size-4 shrink-0 text-azure" aria-hidden />
          <span>{textCopy.headphoneConfirm}</span>
        </label>
        {!sessionState.headphoneConfirmed && !speakerLocked ? (
          <p className="-mt-2 text-sm text-ink-soft">{textCopy.headphoneHint}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft tabular-nums">
          <span>{copy.meta(Math.round(durationMs / 1000), segments.length)}</span>
          <span>
            {formatPassageTime(startMs)} – {formatPassageTime(endMs)}
          </span>
        </div>

        {sessionState.history && sessionState.phase !== "result" ? (
          <p className="text-xs font-semibold text-ink-soft tabular-nums">
            {copy.historyHint(
              sessionState.history.firstScore,
              sessionState.history.bestScore,
              sessionState.history.attemptCount,
            )}
          </p>
        ) : null}

        {sessionState.phase === "countdown" ? (
          <motion.div
            key={`cd-${sessionState.countdownValue}`}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition}
            aria-live="polite"
            className="flex flex-col items-center gap-3 rounded-2xl bg-mist/60 p-5 text-center"
          >
            <p className="text-sm font-semibold text-ink-soft">
              {textCopy.countdownLabel(sessionState.countdownValue)}
            </p>
            <p className="font-display text-6xl font-extrabold text-azure tabular-nums">
              {sessionState.countdownValue}
            </p>
            <Button
              tone="outlineInk"
              className="min-h-11"
              onClick={() => controllerRef.current?.cancel()}
            >
              {textCopy.cancel}
            </Button>
          </motion.div>
        ) : sessionState.phase === "shadowing" ? (
          <div
            aria-live="polite"
            className="flex flex-col gap-3 rounded-2xl border border-azure/20 bg-mist/50 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-azure">
                <span className="inline-flex items-end gap-0.5" aria-hidden>
                  <span className="h-3 w-1 rounded-full bg-azure animate-wave motion-reduce:animate-none" />
                  <span className="h-4 w-1 rounded-full bg-azure animate-wave [animation-delay:120ms] motion-reduce:animate-none" />
                  <span className="h-2.5 w-1 rounded-full bg-azure animate-wave [animation-delay:240ms] motion-reduce:animate-none" />
                </span>
                <span>{copy.shadowingLive}</span>
              </div>
              <span className="text-xs font-semibold text-ink tabular-nums">
                {copy.sentenceProgress(activeSentenceNumber, segments.length)} · {progressPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-azure transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                tone="blue"
                className="min-h-13 w-full sm:w-auto"
                onClick={() => void controllerRef.current?.stopAndScore()}
              >
                <Square className="size-4" aria-hidden />
                {textCopy.stopAndScore}
              </Button>
              <Button
                tone="outlineInk"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => controllerRef.current?.cancel()}
              >
                {textCopy.cancel}
              </Button>
            </div>
          </div>
        ) : sessionState.phase === "scoring" ? (
          <div
            aria-live="polite"
            className="flex items-center justify-center gap-3 rounded-2xl bg-mist/60 p-5 text-base font-semibold text-ink"
          >
            <Loader2
              className="size-5 animate-spin text-azure motion-reduce:animate-none"
              aria-hidden
            />
            <span>{copy.scoring}</span>
          </div>
        ) : sessionState.phase === "quota_exceeded" ? (
          <StateNotice
            action={
              <Button
                tone="outlineInk"
                className="min-h-11"
                onClick={() => void toggleListenWithoutScore()}
              >
                {effectiveListeningNoScore ? (
                  <Square className="size-4" aria-hidden />
                ) : (
                  <Volume2 className="size-4" aria-hidden />
                )}
                {effectiveListeningNoScore
                  ? textCopy.stopListening
                  : textCopy.playWithoutScoring}
              </Button>
            }
          >
            {sessionState.errorMessage ?? textCopy.quotaNotice}
          </StateNotice>
        ) : (
          <div className="flex flex-col gap-3">
            {sessionState.phase === "error" && sessionState.errorMessage ? (
              <StateNotice
                tone="error"
                action={
                  sessionState.canRetryScore ? (
                    <Button
                      tone="blue"
                      className="min-h-11"
                      onClick={() => void controllerRef.current?.retryScore()}
                    >
                      <RotateCcw className="size-4" aria-hidden />
                      {textCopy.rescore}
                    </Button>
                  ) : undefined
                }
              >
                {sessionState.errorMessage}
              </StateNotice>
            ) : null}

            {sessionState.phase !== "result" ? (
              <Button
                tone="blue"
                className="min-h-13 w-full sm:w-auto sm:self-start"
                disabled={!canStart}
                onClick={() => void controllerRef.current?.startFull()}
              >
                <Play className="size-4" aria-hidden />
                {copy.startFull}
              </Button>
            ) : null}
          </div>
        )}
      </div>

      {/* Assessment result + comparison + per-sentence breakdown */}
      {sessionState.phase === "result" && sessionState.currentResult ? (
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
          className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-display text-4xl font-extrabold tabular-nums text-ink">
                {textCopy.scoreValue(sessionState.currentResult.result.overall)}
              </span>
              {sessionState.currentResult.result.overall >= SHADOW_PASS_SCORE ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-3 py-1 text-sm font-semibold text-good">
                  <Check className="size-4" aria-hidden />
                  {textCopy.passLabel}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-3 py-1 text-sm font-semibold text-warn">
                  <AlertTriangle className="size-4" aria-hidden />
                  {textCopy.retryHint}
                </span>
              )}
            </div>
            <span className="rounded-full bg-azure/10 px-3 py-1 text-sm font-semibold text-azure">
              {copy.speedBadge}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-mist/50 p-3">
              <dt className="text-xs font-semibold text-ink-soft">{textCopy.metrics.accuracy}</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                {Math.round(sessionState.currentResult.result.accuracy)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/50 p-3">
              <dt className="text-xs font-semibold text-ink-soft">{textCopy.metrics.fluency}</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                {Math.round(sessionState.currentResult.result.fluency)}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/50 p-3">
              <dt className="text-xs font-semibold text-ink-soft">{textCopy.metrics.prosody}</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                {sessionState.currentResult.result.prosody !== null
                  ? Math.round(sessionState.currentResult.result.prosody)
                  : "—"}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/50 p-3">
              <dt className="text-xs font-semibold text-ink-soft">
                {textCopy.metrics.completeness}
              </dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                {Math.round(sessionState.currentResult.result.completeness)}
              </dd>
            </div>
          </dl>

          {/* Progress comparison: first attempt & best attempt */}
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-base font-bold text-ink">{copy.comparisonTitle}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 rounded-2xl border border-ink/10 bg-mist/40 p-4">
                <p className="text-xs font-semibold text-ink-soft">{copy.firstCardTitle}</p>
                <p className="font-display text-xl font-bold tabular-nums text-ink">
                  {copy.firstScoreLabel(sessionState.currentResult.comparison.firstScore)}
                </p>
                {sessionState.currentResult.comparison.attemptCount === 1 ? (
                  <p className="text-sm text-ink-soft">{copy.firstAttemptNote}</p>
                ) : (
                  <p
                    className={`text-sm font-semibold tabular-nums ${
                      sessionState.currentResult.comparison.deltaFromFirst > 0
                        ? "text-good"
                        : sessionState.currentResult.comparison.deltaFromFirst < 0
                          ? "text-bad"
                          : "text-ink-soft"
                    }`}
                  >
                    {copy.deltaPoints(sessionState.currentResult.comparison.deltaFromFirst)}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5 rounded-2xl border border-ink/10 bg-mist/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink-soft">{copy.bestCardTitle}</p>
                  {sessionState.currentResult.comparison.isNewBest ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-good/15 px-2.5 py-0.5 text-xs font-bold text-good">
                      <Trophy className="size-3.5" aria-hidden />
                      {copy.newBestBadge}
                    </span>
                  ) : null}
                </div>
                <p className="font-display text-xl font-bold tabular-nums text-ink">
                  {copy.bestScoreLabel(sessionState.currentResult.comparison.bestScore)}
                </p>
                {sessionState.currentResult.comparison.attemptCount === 1 ? (
                  <p className="text-sm text-ink-soft">{copy.firstAttemptNote}</p>
                ) : sessionState.currentResult.comparison.isNewBest ? (
                  <p className="text-sm font-semibold tabular-nums text-good">
                    {copy.deltaPoints(sessionState.currentResult.comparison.deltaFromBest)}
                  </p>
                ) : sessionState.currentResult.comparison.deltaFromBest === 0 ? (
                  <p className="text-sm font-semibold text-ink-soft">{copy.sameAsRecord}</p>
                ) : (
                  <p className="text-sm font-semibold tabular-nums text-bad">
                    {copy.belowRecord(sessionState.currentResult.comparison.deltaFromBest)}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              tone="blue"
              className="min-h-13 w-full sm:w-auto"
              onClick={() => controllerRef.current?.repeatFull()}
            >
              <RotateCcw className="size-4" aria-hidden />
              {copy.repeatFull}
            </Button>
            <Button
              tone="outlineInk"
              className="min-h-11 w-full sm:w-auto"
              onClick={onExit}
            >
              {copy.back}
            </Button>
          </div>

          <div className="flex flex-col gap-3 border-t border-ink/10 pt-4">
            <h4 className="font-display text-base font-bold text-ink">
              {textCopy.sentenceResultsTitle}
            </h4>
            <ol className="flex flex-col gap-3">
              {sessionState.currentResult.sentences.map((sent, idx) => {
                const sentTone =
                  sent.score >= threshold.good
                    ? "bg-good/10 text-good"
                    : sent.score >= threshold.warn
                      ? "bg-warn/10 text-warn"
                      : "bg-bad/10 text-bad";
                return (
                  <li
                    key={sent.segmentId}
                    className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-mist/30 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-soft">
                        {textCopy.sentenceLabel(idx + 1)} · {sent.speakerLabel}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-bold tabular-nums ${sentTone}`}
                      >
                        {textCopy.scoreValue(sent.score)}
                      </span>
                    </div>
                    {sent.words.length > 0 ? (
                      <div lang="en" className="flex flex-wrap gap-1.5">
                        {sent.words.map((w, wIdx) => {
                          const status = classifyWordByThreshold(w, threshold);
                          return (
                            <span
                              key={`${sent.segmentId}-w-${wIdx}`}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium ${wordStatusClasses(status)}`}
                            >
                              <WordStatusIcon status={status} />
                              <span>{w.word}</span>
                              <span className="sr-only">{repeatWordLabels[status]}</span>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p lang="en" className="text-base text-ink">
                        {sent.text}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </motion.div>
      ) : null}
    </div>
  );
}
