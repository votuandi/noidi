"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Loader2,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Square,
  TrendingUp,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/button";
import { shadowingCopy } from "../../../content/shadowing";
import { StateNotice } from "../../admin/components/state-notice";
import type { PlayerLesson } from "../../player/controls";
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
} from "../../../lib/scoring/types";
import { playTurnCue } from "../cue";
import {
  formatPassageTime,
  nextRecommendedSpeed,
  PEEK_DURATION_MS,
  resolveShadowPassages,
  SHADOW_PASS_SCORE,
  SHADOW_SPEEDS,
  splitPassageAssessmentBySentence,
  type SentenceAssessment,
  type ShadowPassage,
  type ShadowSpeed,
} from "../passages";

const copy = shadowingCopy.shadowText;
const blindCopy = shadowingCopy.shadowBlind;
const repeatWordLabels = shadowingCopy.repeat.feedback.wordStatusLabels;

export type ShadowTextVariant = "text" | "blind";

export type ShadowTextPhase =
  | "ready"
  | "countdown"
  | "shadowing"
  | "scoring"
  | "result"
  | "error"
  | "quota_exceeded"
  | "summary";

export interface ShadowAudioLike {
  playFrom(startMs: number, speed: ShadowSpeed): Promise<void>;
  pause(): void;
  getCurrentTimeMs(): number;
}

export interface ShadowScoringAdapterLike {
  assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale?: string,
    options?: AssessOptions,
  ): Promise<AssessmentResult>;
}

export interface PassageResultSnapshot {
  result: AssessmentResult;
  sentences: SentenceAssessment[];
  fluencyDelta: number | null;
  prosodyDelta: number | null;
  speed: ShadowSpeed;
  peekCount: number;
}

export interface ShadowTextState {
  phase: ShadowTextPhase;
  passageIndex: number;
  speed: ShadowSpeed;
  headphoneConfirmed: boolean;
  countdownValue: number;
  activeTimeMs: number;
  errorMessage: string | null;
  canRetryScore: boolean;
  quotaExceeded: boolean;
  listeningWithoutScore: boolean;
  currentResult: PassageResultSnapshot | null;
  practicedScores: Record<number, number>;
  maxPassedSpeed: ShadowSpeed | null;
  isPeeking: boolean;
  peekRemainingSec: number;
  peekCount: number;
  totalPeeks: number;
  peeksByPassage: Record<number, number>;
}

export interface ShadowTextController {
  getState(): ShadowTextState;
  setSpeakerLocked(locked: boolean): void;
  setHeadphoneConfirmed(confirmed: boolean): void;
  setSpeed(speed: ShadowSpeed): void;
  selectPassage(index: number): void;
  startPassage(): Promise<void>;
  triggerPeek(): void;
  stopAndScore(): Promise<void>;
  retryScore(): Promise<void>;
  repeatCurrent(): void;
  upgradeSpeedAndPrepare(nextSpeed: ShadowSpeed): void;
  nextPassageOrSummary(): void;
  restartSession(): void;
  cancel(): void;
  dispose(): void;
  handleAudioEnded(): void;
}

export interface ShadowTextControllerDeps {
  lessonSlug: string;
  version: number | null;
  mode: "learner" | "preview";
  variant?: ShadowTextVariant;
  passages: readonly ShadowPassage[];
  speakerLocked: boolean;
  micCheckedGood: boolean;
  learnerLevel: CefrLevel | null;
  recorder: WavRecorder;
  adapter: ShadowScoringAdapterLike;
  audio: ShadowAudioLike;
  playCue?: () => void;
  onTrack?: (score: number, segmentId: string) => void;
  onPassedShadowText?: () => void;
  onStateChange?: (state: ShadowTextState) => void;
  countdownStepMs?: number;
  tailWaitMs?: number;
  peekDurationMs?: number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

const TAIL_WAIT_MS = 450;
const COUNTDOWN_STEP_MS = 1_000;

export function createShadowTextController(deps: ShadowTextControllerDeps): ShadowTextController {
  const variant: ShadowTextVariant = deps.variant ?? "text";
  const setTimeoutFn = deps.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = deps.clearTimeoutFn ?? clearTimeout;
  const countdownStepMs = deps.countdownStepMs ?? COUNTDOWN_STEP_MS;
  const tailWaitMs = deps.tailWaitMs ?? TAIL_WAIT_MS;
  const peekDurationMs = deps.peekDurationMs ?? PEEK_DURATION_MS;
  const playCue = deps.playCue ?? (() => void playTurnCue());

  let disposed = false;
  let speakerLocked = deps.speakerLocked;
  let runToken = 0;
  let activeTimer: ReturnType<typeof setTimeout> | null = null;
  let peekTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveActiveWait: ((ok: boolean) => void) | null = null;
  let activeAbortController: AbortController | null = null;
  let pendingWav: RecordedWav | null = null;
  let stoppingForScore = false;
  const prevMetricsByPassage = new Map<number, { fluency: number; prosody: number | null }>();

  let state: ShadowTextState = {
    phase: "ready",
    passageIndex: 0,
    speed: 0.75,
    headphoneConfirmed: deps.micCheckedGood,
    countdownValue: 3,
    activeTimeMs: deps.passages[0]?.startMs ?? 0,
    errorMessage: null,
    canRetryScore: false,
    quotaExceeded: false,
    listeningWithoutScore: false,
    currentResult: null,
    practicedScores: {},
    maxPassedSpeed: null,
    isPeeking: false,
    peekRemainingSec: 0,
    peekCount: 0,
    totalPeeks: 0,
    peeksByPassage: {},
  };

  function emit(patch: Partial<ShadowTextState>) {
    if (disposed) return;
    state = { ...state, ...patch };
    deps.onStateChange?.(state);
  }

  function clearPeekTimer() {
    if (peekTimer !== null) {
      clearTimeoutFn(peekTimer);
      peekTimer = null;
    }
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
    clearPeekTimer();
    if (activeAbortController !== null) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    stoppingForScore = false;
    deps.audio.pause();
    deps.recorder.cancel();
  }

  function currentPassage(): ShadowPassage | undefined {
    return deps.passages[state.passageIndex];
  }

  async function scoreWav(wav: RecordedWav, passage: ShadowPassage, token: number): Promise<void> {
    if (activeAbortController !== null) {
      activeAbortController.abort();
    }
    const abortController = new AbortController();
    activeAbortController = abortController;
    emit({ phase: "scoring", errorMessage: null, canRetryScore: false });

    const assessMode = variant === "blind" ? "shadow_blind" : "shadow_text";
    const attemptPeekCount = variant === "blind" ? state.peekCount : 0;

    try {
      const result = await deps.adapter.assess(wav.wavBytes, passage.text, "en-US", {
        mode: assessMode,
        timeoutMs: 15_000,
        signal: abortController.signal,
        level: deps.learnerLevel ?? "default",
        persist:
          deps.mode === "learner"
            ? {
                lessonSlug: deps.lessonSlug,
                segmentId: passage.segmentIds[0],
                mode: assessMode,
                passageIndex: passage.index,
                passageSegmentIds: passage.segmentIds,
                speed: state.speed,
                ...(variant === "blind" ? { peekCount: attemptPeekCount } : {}),
              }
            : undefined,
      });

      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      if (disposed || token !== runToken || abortController.signal.aborted) return;

      const sentences = splitPassageAssessmentBySentence(passage.segments, result);
      const prev = prevMetricsByPassage.get(passage.index);
      const fluencyDelta = prev ? Math.round(result.fluency - prev.fluency) : null;
      const prosodyDelta =
        prev && prev.prosody !== null && result.prosody !== null
          ? Math.round(result.prosody - prev.prosody)
          : null;
      prevMetricsByPassage.set(passage.index, {
        fluency: result.fluency,
        prosody: result.prosody,
      });

      const nextScores = { ...state.practicedScores, [passage.index]: result.overall };
      const nextPeeksByPassage = {
        ...state.peeksByPassage,
        [passage.index]: attemptPeekCount,
      };
      const nextMaxSpeed: ShadowSpeed | null =
        result.overall >= SHADOW_PASS_SCORE &&
        (state.maxPassedSpeed === null || state.speed > state.maxPassedSpeed)
          ? state.speed
          : state.maxPassedSpeed;

      pendingWav = null;

      if (deps.mode === "learner") {
        deps.onTrack?.(result.overall, passage.segmentIds[0]);
      }
      if (variant === "text" && result.overall >= SHADOW_PASS_SCORE) {
        deps.onPassedShadowText?.();
      }

      emit({
        phase: "result",
        errorMessage: null,
        canRetryScore: false,
        isPeeking: false,
        peekRemainingSec: 0,
        practicedScores: nextScores,
        peeksByPassage: nextPeeksByPassage,
        maxPassedSpeed: nextMaxSpeed,
        currentResult: {
          result,
          sentences,
          fluencyDelta,
          prosodyDelta,
          speed: state.speed,
          peekCount: attemptPeekCount,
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
          errorMessage: err.message || copy.quotaNotice,
        });
        return;
      }
      if (err instanceof ScoringError && err.code === "locked") {
        pendingWav = null;
        emit({
          phase: "error",
          canRetryScore: false,
          errorMessage: err.message || blindCopy.lockedApiError,
        });
        return;
      }
      emit({
        phase: "error",
        canRetryScore: pendingWav !== null,
        errorMessage: err instanceof Error && err.message ? err.message : copy.errors.score,
      });
    }
  }

  async function finishShadowingAndScore(): Promise<void> {
    if (state.phase !== "shadowing" || stoppingForScore) return;
    const passage = currentPassage();
    if (!passage) return;
    stoppingForScore = true;
    clearPeekTimer();
    if (state.isPeeking) {
      emit({ isPeeking: false, peekRemainingSec: 0 });
    }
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
      emit({ phase: "error", canRetryScore: false, errorMessage: copy.errors.mic });
      return;
    }

    stoppingForScore = false;
    if (disposed || token !== runToken) return;
    pendingWav = recorded;
    await scoreWav(recorded, passage, token);
  }

  function cancelRun() {
    runToken += 1;
    stopHardware();
    pendingWav = null;
    const passage = currentPassage();
    emit({
      phase: state.quotaExceeded ? "quota_exceeded" : "ready",
      activeTimeMs: passage?.startMs ?? 0,
      errorMessage: null,
      canRetryScore: false,
      listeningWithoutScore: false,
      isPeeking: false,
      peekRemainingSec: 0,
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

    setSpeed(speed: ShadowSpeed) {
      if (state.phase === "countdown" || state.phase === "shadowing" || state.phase === "scoring") {
        return;
      }
      emit({ speed });
    },

    selectPassage(index: number) {
      if (index < 0 || index >= deps.passages.length) return;
      runToken += 1;
      stopHardware();
      pendingWav = null;
      emit({
        phase: state.quotaExceeded ? "quota_exceeded" : "ready",
        passageIndex: index,
        activeTimeMs: deps.passages[index].startMs,
        errorMessage: null,
        canRetryScore: false,
        listeningWithoutScore: false,
        currentResult: null,
        isPeeking: false,
        peekRemainingSec: 0,
        peekCount: 0,
      });
    },

    async startPassage(): Promise<void> {
      if (speakerLocked || !state.headphoneConfirmed) return;
      const passage = currentPassage();
      if (!passage) return;

      runToken += 1;
      const token = runToken;
      stopHardware();
      pendingWav = null;

      for (const step of [3, 2, 1]) {
        if (disposed || token !== runToken) return;
        emit({
          phase: "countdown",
          countdownValue: step,
          activeTimeMs: passage.startMs,
          errorMessage: null,
          canRetryScore: false,
          currentResult: null,
          isPeeking: false,
          peekRemainingSec: 0,
          peekCount: 0,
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
        emit({ phase: "error", canRetryScore: false, errorMessage: copy.errors.mic });
        return;
      }

      if (disposed || token !== runToken) {
        deps.recorder.cancel();
        return;
      }

      try {
        await deps.audio.playFrom(passage.startMs, state.speed);
      } catch {
        deps.recorder.cancel();
        if (disposed || token !== runToken) return;
        emit({ phase: "error", canRetryScore: false, errorMessage: copy.errors.audio });
        return;
      }

      if (disposed || token !== runToken) {
        stopHardware();
        return;
      }

      emit({ phase: "shadowing", activeTimeMs: passage.startMs });
    },

    triggerPeek() {
      if (
        disposed ||
        variant !== "blind" ||
        state.phase !== "shadowing" ||
        state.isPeeking
      ) {
        return;
      }

      clearPeekTimer();
      const token = runToken;
      const stepMs = Math.min(1_000, peekDurationMs);
      let remainingMs = peekDurationMs;

      emit({
        isPeeking: true,
        peekRemainingSec: Math.max(1, Math.ceil(remainingMs / 1_000)),
        peekCount: state.peekCount + 1,
        totalPeeks: state.totalPeeks + 1,
      });

      const scheduleNext = () => {
        const delay = Math.min(stepMs, remainingMs);
        peekTimer = setTimeoutFn(() => {
          peekTimer = null;
          if (disposed || token !== runToken || state.phase !== "shadowing") {
            return;
          }
          remainingMs -= delay;
          if (remainingMs <= 0) {
            emit({ isPeeking: false, peekRemainingSec: 0 });
          } else {
            emit({ peekRemainingSec: Math.max(1, Math.ceil(remainingMs / 1_000)) });
            scheduleNext();
          }
        }, delay);
      };

      scheduleNext();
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
      const passage = currentPassage();
      if (!passage || !pendingWav) return;
      runToken += 1;
      const token = runToken;
      await scoreWav(pendingWav, passage, token);
    },

    repeatCurrent() {
      const passage = currentPassage();
      runToken += 1;
      stopHardware();
      pendingWav = null;
      emit({
        phase: "ready",
        activeTimeMs: passage?.startMs ?? 0,
        errorMessage: null,
        canRetryScore: false,
        currentResult: null,
        peekCount: 0,
      });
    },

    upgradeSpeedAndPrepare(nextSpeed: ShadowSpeed) {
      const passage = currentPassage();
      runToken += 1;
      stopHardware();
      pendingWav = null;
      emit({
        phase: "ready",
        speed: nextSpeed,
        activeTimeMs: passage?.startMs ?? 0,
        errorMessage: null,
        canRetryScore: false,
        currentResult: null,
        peekCount: 0,
      });
    },

    nextPassageOrSummary() {
      runToken += 1;
      stopHardware();
      pendingWav = null;
      if (state.passageIndex + 1 < deps.passages.length) {
        const nextIndex = state.passageIndex + 1;
        emit({
          phase: "ready",
          passageIndex: nextIndex,
          activeTimeMs: deps.passages[nextIndex].startMs,
          errorMessage: null,
          canRetryScore: false,
          currentResult: null,
          peekCount: 0,
        });
      } else {
        emit({ phase: "summary", errorMessage: null, canRetryScore: false, peekCount: 0 });
      }
    },

    restartSession() {
      runToken += 1;
      stopHardware();
      pendingWav = null;
      prevMetricsByPassage.clear();
      emit({
        phase: "ready",
        passageIndex: 0,
        speed: 0.75,
        activeTimeMs: deps.passages[0]?.startMs ?? 0,
        errorMessage: null,
        canRetryScore: false,
        currentResult: null,
        practicedScores: {},
        maxPassedSpeed: null,
        isPeeking: false,
        peekRemainingSec: 0,
        peekCount: 0,
        totalPeeks: 0,
        peeksByPassage: {},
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

function formatSpeed(speed: ShadowSpeed): string {
  return `${speed}×`;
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

export function ShadowTextSession({
  lesson,
  version,
  mode,
  variant = "text",
  audioUrl,
  shadowPassages = null,
  speakerLocked,
  micCheckedGood,
  learnerLevel = null,
  speechThresholds,
  onExit,
  onRecheckMic,
  onPassedShadowText,
}: {
  lesson: PlayerLesson;
  version: number | null;
  mode: "learner" | "preview";
  variant?: ShadowTextVariant;
  audioUrl: string | null;
  shadowPassages?: string[][] | null;
  speakerLocked: boolean;
  micCheckedGood: boolean;
  learnerLevel?: CefrLevel | null;
  speechThresholds?: SpeechColorThresholds;
  onExit: () => void;
  onRecheckMic?: () => void;
  onPassedShadowText?: () => void;
}) {
  const isBlind = variant === "blind";
  const sessionTitle = isBlind ? blindCopy.title : copy.title;
  const passages = useMemo(
    () => resolveShadowPassages(lesson.segments, shadowPassages),
    [lesson.segments, shadowPassages],
  );
  const { threshold } = useMemo(
    () => resolveClientThresholds(speechThresholds, learnerLevel),
    [speechThresholds, learnerLevel],
  );
  const reduced = useReducedMotion();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<WavRecorder | null>(null);
  const adapterRef = useRef<ShadowScoringAdapterLike | null>(null);
  const controllerRef = useRef<ShadowTextController | null>(null);
  const sentenceRefs = useRef<Map<string, HTMLElement>>(new Map());
  const lastScrolledIdRef = useRef<string | null>(null);
  const initialSpeakerLockedRef = useRef(speakerLocked);
  const initialMicCheckedGoodRef = useRef(micCheckedGood);
  const onPassedShadowTextRef = useRef(onPassedShadowText);
  useEffect(() => {
    onPassedShadowTextRef.current = onPassedShadowText;
  }, [onPassedShadowText]);
  const liveVisualRef = useRef<{
    activeSegId: string | null;
    activeWordIndex: number;
    progressPct: number;
  }>({ activeSegId: null, activeWordIndex: -1, progressPct: 0 });

  const [showVi, setShowVi] = useState(false);
  const [liveVisual, setLiveVisual] = useState<{
    activeSegId: string | null;
    activeWordIndex: number;
    progressPct: number;
  }>({ activeSegId: null, activeWordIndex: -1, progressPct: 0 });
  const [listeningNoScore, setListeningNoScore] = useState(false);

  const [sessionState, setSessionState] = useState<ShadowTextState>(() => ({
    phase: "ready",
    passageIndex: 0,
    speed: 0.75,
    headphoneConfirmed: micCheckedGood,
    countdownValue: 3,
    activeTimeMs: passages[0]?.startMs ?? 0,
    errorMessage: null,
    canRetryScore: false,
    quotaExceeded: false,
    listeningWithoutScore: false,
    currentResult: null,
    practicedScores: {},
    maxPassedSpeed: null,
    isPeeking: false,
    peekRemainingSec: 0,
    peekCount: 0,
    totalPeeks: 0,
    peeksByPassage: {},
  }));

  useEffect(() => {
    const recorder = createWavRecorder();
    const adapter = createClientScoringAdapter();
    recorderRef.current = recorder;
    adapterRef.current = adapter;

    const audioBridge: ShadowAudioLike = {
      async playFrom(startMs: number, speed: ShadowSpeed) {
        const el = audioRef.current;
        if (!el) throw new Error(copy.errors.audio);
        el.currentTime = startMs / 1000;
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

    const controller = createShadowTextController({
      lessonSlug: lesson.slug,
      version,
      mode,
      variant,
      passages,
      speakerLocked: initialSpeakerLockedRef.current,
      micCheckedGood: initialMicCheckedGoodRef.current,
      learnerLevel,
      recorder,
      adapter,
      audio: audioBridge,
      onTrack: (score) => {
        if (version === null) return;
        track("sentence_recorded", {
          lesson_slug: lesson.slug,
          lesson_version: version,
          mode: variant === "blind" ? "shadow_blind" : "shadow_text",
          score,
        });
      },
      onPassedShadowText: () => {
        onPassedShadowTextRef.current?.();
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
  }, [lesson.slug, version, mode, variant, passages, learnerLevel]);

  const currentPassage = passages[sessionState.passageIndex] ?? null;
  const effectiveListeningNoScore = !speakerLocked && listeningNoScore;

  // Sync speakerLocked without recreating controller (preserves session progress)
  useEffect(() => {
    initialSpeakerLockedRef.current = speakerLocked;
    controllerRef.current?.setSpeakerLocked(speakerLocked);
    if (speakerLocked) {
      audioRef.current?.pause();
    }
  }, [speakerLocked]);

  // Auto-confirm headphones when mic check becomes good without resetting session
  useEffect(() => {
    initialMicCheckedGoodRef.current = micCheckedGood;
    if (micCheckedGood && controllerRef.current && !controllerRef.current.getState().headphoneConfirmed) {
      controllerRef.current.setHeadphoneConfirmed(true);
    }
  }, [micCheckedGood]);

  // rAF loop to highlight words and auto-stop at passage endMs (only re-renders on word/pct change)
  useEffect(() => {
    if ((sessionState.phase !== "shadowing" && !effectiveListeningNoScore) || !currentPassage) {
      liveVisualRef.current = { activeSegId: null, activeWordIndex: -1, progressPct: 0 };
      lastScrolledIdRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = () => {
      const el = audioRef.current;
      if (!el) return;
      const nowMs = Math.round(el.currentTime * 1000);

      const activeSeg =
        currentPassage.segments.find((s) => nowMs >= s.startMs && nowMs <= s.endMs) ?? null;
      const activeSegId = activeSeg?.id ?? null;
      const activeWordIndex = activeSeg
        ? activeSeg.words.findIndex((w) => nowMs >= w.s && nowMs <= w.e)
        : -1;
      const progressPct =
        currentPassage.durationMs > 0
          ? Math.max(
              0,
              Math.min(
                100,
                Math.round(((nowMs - currentPassage.startMs) / currentPassage.durationMs) * 100),
              ),
            )
          : 0;

      if (activeSeg && activeSeg.id !== lastScrolledIdRef.current) {
        lastScrolledIdRef.current = activeSeg.id;
        sentenceRefs.current.get(activeSeg.id)?.scrollIntoView({
          block: "nearest",
          behavior: reduced ? "auto" : "smooth",
        });
      }

      const prev = liveVisualRef.current;
      if (
        prev.activeSegId !== activeSegId ||
        prev.activeWordIndex !== activeWordIndex ||
        prev.progressPct !== progressPct
      ) {
        const next = { activeSegId, activeWordIndex, progressPct };
        liveVisualRef.current = next;
        setLiveVisual(next);
      }

      if (nowMs >= currentPassage.endMs) {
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
  }, [sessionState.phase, effectiveListeningNoScore, currentPassage, reduced]);

  if (passages.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Button tone="mist" className="min-h-11 px-4 text-sm" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden />
            {copy.back}
          </Button>
        </div>
        <StateNotice>{isBlind ? blindCopy.emptyPassages : copy.emptyPassages}</StateNotice>
      </div>
    );
  }

  const practicedValues = Object.values(sessionState.practicedScores);
  const avgScore =
    practicedValues.length > 0
      ? Math.round(practicedValues.reduce((a, b) => a + b, 0) / practicedValues.length)
      : null;

  const isLivePlayback = sessionState.phase === "shadowing" || effectiveListeningNoScore;
  const progressPct = isLivePlayback ? liveVisual.progressPct : 0;

  const recommendedNextSpeed =
    sessionState.currentResult !== null
      ? nextRecommendedSpeed(
          sessionState.currentResult.speed,
          sessionState.currentResult.result.overall,
        )
      : null;

  const canStart =
    !speakerLocked &&
    sessionState.headphoneConfirmed &&
    audioUrl !== null &&
    currentPassage !== null &&
    sessionState.phase !== "countdown" &&
    sessionState.phase !== "shadowing" &&
    sessionState.phase !== "scoring";

  async function toggleListenWithoutScore() {
    const el = audioRef.current;
    if (!el || !currentPassage || speakerLocked) return;
    if (effectiveListeningNoScore) {
      el.pause();
      setListeningNoScore(false);
      return;
    }
    el.currentTime = currentPassage.startMs / 1000;
    el.playbackRate = sessionState.speed;
    (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    try {
      await el.play();
      setListeningNoScore(true);
    } catch {
      setListeningNoScore(false);
    }
  }

  const transition = reduced ? { duration: 0 } : { type: "spring" as const, bounce: 0, duration: 0.3 };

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
        <div className="flex items-center gap-2 text-sm font-semibold text-ink tabular-nums">
          <span className="font-display text-xl font-bold text-ink">{sessionTitle}</span>
          <span aria-hidden className="text-ink-soft">·</span>
          <span className="rounded-full bg-white px-3 py-1 text-azure">
            {copy.passageLabel(sessionState.passageIndex + 1, passages.length)}
          </span>
        </div>
      </div>

      {mode === "preview" ? <StateNotice>{copy.previewNotice}</StateNotice> : null}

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
              {copy.recheckMic}
            </Button>
          }
        >
          <p className="font-semibold text-ink">
            {isBlind ? blindCopy.speakerLockedTitle : copy.speakerLockedTitle}
          </p>
          <p className="mt-1 text-sm text-ink-soft">{copy.speakerLockedBody}</p>
        </StateNotice>
      ) : null}

      {sessionState.phase !== "summary" ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={sessionTitle}>
          {passages.map((p, idx) => {
            const active = idx === sessionState.passageIndex;
            const doneScore = sessionState.practicedScores[idx];
            return (
              <button
                key={p.segmentIds.join("-")}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setListeningNoScore(false);
                  controllerRef.current?.selectPassage(idx);
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-azure text-white"
                    : "border border-ink/10 bg-white text-ink hover:bg-mist/60"
                }`}
              >
                <span>{copy.passageTab(idx + 1)}</span>
                {doneScore !== undefined ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-mist text-ink-soft"
                    }`}
                  >
                    {Math.round(doneScore)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {sessionState.phase === "summary" ? (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
          className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-5 sm:p-6"
        >
          <h3 className="font-display text-xl font-bold text-ink">
            {isBlind ? blindCopy.summary.title : copy.summary.title}
          </h3>
          <dl className={`grid grid-cols-1 gap-3 ${isBlind ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
            <div className="rounded-2xl bg-mist/50 p-4">
              <dt className="text-sm text-ink-soft">{copy.summary.practicedLabel}</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
                {practicedValues.length}/{passages.length}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/50 p-4">
              <dt className="text-sm text-ink-soft">{copy.summary.avgScoreLabel}</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-azure">
                {avgScore !== null ? copy.scoreValue(avgScore) : copy.summary.noScore}
              </dd>
            </div>
            <div className="rounded-2xl bg-mist/50 p-4">
              <dt className="text-sm text-ink-soft">{copy.summary.maxSpeedLabel}</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-good">
                {sessionState.maxPassedSpeed
                  ? formatSpeed(sessionState.maxPassedSpeed)
                  : copy.summary.noSpeed}
              </dd>
            </div>
            {isBlind ? (
              <div className="rounded-2xl bg-mist/50 p-4">
                <dt className="text-sm text-ink-soft">{blindCopy.summary.totalPeeksLabel}</dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
                  {sessionState.totalPeeks}
                </dd>
              </div>
            ) : null}
          </dl>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button
              tone="blue"
              className="min-h-13 w-full sm:w-auto"
              onClick={() => controllerRef.current?.restartSession()}
            >
              <RotateCcw className="size-4" aria-hidden />
              {copy.summary.restartAll}
            </Button>
            <Button
              tone="outlineInk"
              className="min-h-11 w-full sm:w-auto"
              onClick={onExit}
            >
              {copy.summary.backToModes}
            </Button>
          </div>
        </motion.div>
      ) : currentPassage ? (
        <>
          {/* Control card */}
          <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4 sm:p-6">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                checked={sessionState.headphoneConfirmed}
                disabled={speakerLocked || sessionState.phase === "countdown" || sessionState.phase === "shadowing" || sessionState.phase === "scoring"}
                onChange={(e) => controllerRef.current?.setHeadphoneConfirmed(e.target.checked)}
                className="size-5 rounded border-ink/30 text-azure focus:ring-azure"
              />
              <Headphones className="size-4 shrink-0 text-azure" aria-hidden />
              <span>{copy.headphoneConfirm}</span>
            </label>
            {!sessionState.headphoneConfirmed && !speakerLocked ? (
              <p className="-mt-2 text-sm text-ink-soft">{copy.headphoneHint}</p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink-soft">{copy.speedLabel}:</span>
              {SHADOW_SPEEDS.map((spd) => {
                const active = sessionState.speed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={active}
                    disabled={
                      sessionState.phase === "countdown" ||
                      sessionState.phase === "shadowing" ||
                      sessionState.phase === "scoring"
                    }
                    onClick={() => controllerRef.current?.setSpeed(spd)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${
                      active
                        ? "bg-azure text-white"
                        : "border border-ink/15 bg-mist/50 text-ink hover:bg-mist"
                    }`}
                  >
                    <span className="tabular-nums">{formatSpeed(spd)}</span>
                    {spd === 0.75 ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          active ? "bg-white/20 text-white" : "bg-sun/50 text-ink"
                        }`}
                      >
                        {copy.firstTimeBadge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft tabular-nums">
              <span>
                {copy.passageMeta(
                  Math.round(currentPassage.durationMs / 1000),
                  currentPassage.segments.length,
                )}
              </span>
              <span>
                {formatPassageTime(currentPassage.startMs)} –{" "}
                {formatPassageTime(currentPassage.endMs)}
              </span>
            </div>

            {/* Phase controls */}
            {sessionState.phase === "countdown" ? (
              <motion.div
                key={`cd-${sessionState.countdownValue}`}
                initial={reduced ? false : { opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={transition}
                aria-live="polite"
                className="flex flex-col items-center gap-3 rounded-2xl bg-mist/60 p-5 text-center"
              >
                <p className="text-sm font-semibold text-ink-soft">
                  {copy.countdownLabel(sessionState.countdownValue)}
                </p>
                <p className="font-display text-6xl font-extrabold text-azure tabular-nums">
                  {sessionState.countdownValue}
                </p>
                <Button
                  tone="outlineInk"
                  className="min-h-11"
                  onClick={() => controllerRef.current?.cancel()}
                >
                  {copy.cancel}
                </Button>
              </motion.div>
            ) : sessionState.phase === "shadowing" ? (
              <div
                aria-live="polite"
                className="flex flex-col gap-3 rounded-2xl border border-azure/20 bg-mist/50 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-azure">
                    <span className="inline-flex items-end gap-0.5" aria-hidden>
                      <span className="h-3 w-1 rounded-full bg-azure animate-wave motion-reduce:animate-none" />
                      <span className="h-4 w-1 rounded-full bg-azure animate-wave [animation-delay:120ms] motion-reduce:animate-none" />
                      <span className="h-2.5 w-1 rounded-full bg-azure animate-wave [animation-delay:240ms] motion-reduce:animate-none" />
                    </span>
                    <span>{isBlind ? blindCopy.shadowingLive : copy.shadowingLive}</span>
                  </div>
                  <span className="text-xs font-semibold text-ink-soft tabular-nums">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-azure transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button
                    tone="blue"
                    className="min-h-13 w-full sm:w-auto"
                    onClick={() => void controllerRef.current?.stopAndScore()}
                  >
                    <Square className="size-4" aria-hidden />
                    {copy.stopAndScore}
                  </Button>
                  {isBlind ? (
                    <Button
                      tone="outlineInk"
                      className="min-h-11 w-full sm:w-auto"
                      disabled={sessionState.isPeeking}
                      onClick={() => controllerRef.current?.triggerPeek()}
                    >
                      <Eye className="size-4" aria-hidden />
                      <span aria-live="polite">
                        {sessionState.isPeeking
                          ? blindCopy.peekingButton(sessionState.peekRemainingSec)
                          : blindCopy.peekButton}
                      </span>
                    </Button>
                  ) : null}
                  <Button
                    tone="outlineInk"
                    className="min-h-11 w-full sm:w-auto"
                    onClick={() => controllerRef.current?.cancel()}
                  >
                    {copy.cancel}
                  </Button>
                </div>
              </div>
            ) : sessionState.phase === "scoring" ? (
              <div
                aria-live="polite"
                className="flex items-center justify-center gap-3 rounded-2xl bg-mist/60 p-5 text-base font-semibold text-ink"
              >
                <Loader2 className="size-5 animate-spin text-azure motion-reduce:animate-none" aria-hidden />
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
                    {effectiveListeningNoScore ? copy.stopListening : copy.playWithoutScoring}
                  </Button>
                }
              >
                {sessionState.errorMessage ?? copy.quotaNotice}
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
                          {copy.rescore}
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
                    onClick={() => void controllerRef.current?.startPassage()}
                  >
                    <Play className="size-4" aria-hidden />
                    {copy.startPassage}
                  </Button>
                ) : null}
              </div>
            )}
          </div>

          {/* Live synchronized transcript box (hidden in blind mode unless peeking) */}
          {!isBlind || sessionState.isPeeking ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-ink-soft">
                    {copy.passageTab(sessionState.passageIndex + 1)}
                  </span>
                  {isBlind && sessionState.isPeeking ? (
                    <span
                      aria-live="polite"
                      className="rounded-full bg-sun/40 px-3 py-0.5 text-xs font-semibold text-ink tabular-nums"
                    >
                      {blindCopy.peekingButton(sessionState.peekRemainingSec)}
                    </span>
                  ) : null}
                </div>
                {!isBlind ? (
                  <button
                    type="button"
                    onClick={() => setShowVi((prev) => !prev)}
                    className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-azure hover:bg-mist"
                  >
                    {showVi ? copy.hideVi : copy.showVi}
                  </button>
                ) : null}
              </div>
              <div className="flex flex-col gap-4">
                {currentPassage.segments.map((seg) => {
                  const isActiveSeg = isLivePlayback && liveVisual.activeSegId === seg.id;

                  return (
                    <div
                      key={seg.id}
                      ref={(el) => {
                        if (el) sentenceRefs.current.set(seg.id, el);
                        else sentenceRefs.current.delete(seg.id);
                      }}
                      className={`rounded-xl p-3 transition-colors ${
                        isActiveSeg ? "bg-mist/70" : "bg-mist/25"
                      }`}
                    >
                      <p className="text-xs font-semibold text-ink-soft">{seg.speakerLabel}</p>
                      <p
                        lang="en"
                        className="mt-1 flex flex-wrap gap-x-1.5 gap-y-1 text-lg leading-relaxed text-ink sm:text-xl"
                      >
                        {seg.words.map((w, wIdx) => {
                          const isSpeaking =
                            isActiveSeg && liveVisual.activeWordIndex === wIdx;
                          return (
                            <span
                              key={`${seg.id}-${wIdx}`}
                              className={
                                isSpeaking
                                  ? "rounded-md bg-sun/60 px-0.5 text-ink"
                                  : "px-0.5"
                              }
                            >
                              {w.t}
                            </span>
                          );
                        })}
                      </p>
                      {!isBlind && showVi && seg.vi ? (
                        <p className="mt-1 text-sm text-ink-soft">{seg.vi}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : sessionState.phase !== "result" ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 sm:p-5">
              <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-mist/50 p-5 text-center">
                <EyeOff className="size-7 text-azure" aria-hidden />
                <p className="text-base font-semibold text-ink">{blindCopy.hiddenTitle}</p>
                <p className="text-sm text-ink-soft">{blindCopy.hiddenHint}</p>
                <span className="mt-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink tabular-nums">
                  {blindCopy.peekBadge(sessionState.peekCount)}
                </span>
              </div>
            </div>
          ) : null}

          {/* Assessment result + per-sentence breakdown */}
          {sessionState.phase === "result" && sessionState.currentResult ? (
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transition}
              className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-4 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-display text-3xl font-extrabold tabular-nums text-ink">
                    {copy.scoreValue(sessionState.currentResult.result.overall)}
                  </span>
                  {sessionState.currentResult.result.overall >= SHADOW_PASS_SCORE ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-3 py-1 text-sm font-semibold text-good">
                      <Check className="size-4" aria-hidden />
                      {copy.passLabel}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-3 py-1 text-sm font-semibold text-warn">
                      <AlertTriangle className="size-4" aria-hidden />
                      {copy.retryHint}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isBlind ? (
                    <span className="rounded-full bg-mist px-3 py-1 text-sm font-semibold text-ink tabular-nums">
                      {blindCopy.resultPeekBadge(sessionState.currentResult.peekCount)}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-mist px-3 py-1 text-sm font-semibold text-ink-soft tabular-nums">
                    {formatSpeed(sessionState.currentResult.speed)}
                  </span>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl bg-mist/50 p-3">
                  <dt className="text-xs font-semibold text-ink-soft">{copy.metrics.accuracy}</dt>
                  <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                    {Math.round(sessionState.currentResult.result.accuracy)}
                  </dd>
                </div>
                <div className="rounded-2xl bg-mist/50 p-3">
                  <dt className="text-xs font-semibold text-ink-soft">{copy.metrics.fluency}</dt>
                  <dd className="mt-1 flex items-baseline gap-1.5 font-display text-xl font-bold tabular-nums text-ink">
                    <span>{Math.round(sessionState.currentResult.result.fluency)}</span>
                    {sessionState.currentResult.fluencyDelta !== null &&
                    sessionState.currentResult.fluencyDelta !== 0 ? (
                      <span
                        className={`text-xs font-semibold ${
                          sessionState.currentResult.fluencyDelta > 0 ? "text-good" : "text-bad"
                        }`}
                      >
                        ({copy.deltaLabel(sessionState.currentResult.fluencyDelta)})
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div className="rounded-2xl bg-mist/50 p-3">
                  <dt className="text-xs font-semibold text-ink-soft">{copy.metrics.prosody}</dt>
                  <dd className="mt-1 flex items-baseline gap-1.5 font-display text-xl font-bold tabular-nums text-ink">
                    <span>
                      {sessionState.currentResult.result.prosody !== null
                        ? Math.round(sessionState.currentResult.result.prosody)
                        : "—"}
                    </span>
                    {sessionState.currentResult.prosodyDelta !== null &&
                    sessionState.currentResult.prosodyDelta !== 0 ? (
                      <span
                        className={`text-xs font-semibold ${
                          sessionState.currentResult.prosodyDelta > 0 ? "text-good" : "text-bad"
                        }`}
                      >
                        ({copy.deltaLabel(sessionState.currentResult.prosodyDelta)})
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div className="rounded-2xl bg-mist/50 p-3">
                  <dt className="text-xs font-semibold text-ink-soft">
                    {copy.metrics.completeness}
                  </dt>
                  <dd className="mt-1 font-display text-xl font-bold tabular-nums text-ink">
                    {Math.round(sessionState.currentResult.result.completeness)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {recommendedNextSpeed !== null ? (
                  <Button
                    tone="blue"
                    className="min-h-13 w-full sm:w-auto"
                    onClick={() =>
                      controllerRef.current?.upgradeSpeedAndPrepare(recommendedNextSpeed)
                    }
                  >
                    <TrendingUp className="size-4" aria-hidden />
                    {copy.upgradeSpeed(formatSpeed(recommendedNextSpeed))}
                  </Button>
                ) : null}
                <Button
                  tone="outlineInk"
                  className="min-h-11 w-full sm:w-auto"
                  onClick={() => controllerRef.current?.repeatCurrent()}
                >
                  <RotateCcw className="size-4" aria-hidden />
                  {copy.repeatPassage}
                </Button>
                <Button
                  tone={recommendedNextSpeed === null ? "blue" : "mist"}
                  className="min-h-11 w-full sm:w-auto"
                  onClick={() => controllerRef.current?.nextPassageOrSummary()}
                >
                  <span>
                    {sessionState.passageIndex + 1 < passages.length
                      ? copy.nextPassage
                      : copy.finish}
                  </span>
                  <ChevronRight className="size-4" aria-hidden />
                </Button>
              </div>

              <div className="flex flex-col gap-3 border-t border-ink/10 pt-4">
                <h4 className="font-display text-base font-bold text-ink">
                  {copy.sentenceResultsTitle}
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
                            {copy.sentenceLabel(idx + 1)} · {sent.speakerLabel}
                          </span>
                          <span
                            className={`rounded-full px-3 py-0.5 text-xs font-bold tabular-nums ${sentTone}`}
                          >
                            {copy.scoreValue(sent.score)}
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
                                  <span className="sr-only">
                                    {repeatWordLabels[status]}
                                  </span>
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
        </>
      ) : null}
    </div>
  );
}
