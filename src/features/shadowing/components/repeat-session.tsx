"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  Pause,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import { Button } from "../../../components/ui/button";
import { shadowingCopy } from "../../../content/shadowing";
import { StateNotice } from "../../admin/components/state-notice";
import { useClipPlayer } from "../../vocab/use-clip-player";
import { createActiveTimer } from "../../../lib/analytics/active-timer";
import { track as defaultTrack } from "../../../lib/analytics/track";
import { createClientScoringAdapter } from "../../../lib/scoring/client";
import type {
  CefrLevel,
  SpeechColorThresholds,
  ThresholdLevelKey,
} from "../../../lib/scoring/thresholds";
import {
  ScoringError,
  type AssessOptions,
  type AssessmentResult,
  type SavedRecordingPair,
} from "../../../lib/scoring/types";
import { PronunciationFeedback } from "../../scoring/components/pronunciation-feedback";
import { ScoreReportPanel } from "../../scoring/components/score-report-panel";
import { resolveClientThresholds } from "../../scoring/feedback";
import type { PracticeItem } from "../chunks";
import { playTurnCue as defaultPlayTurnCue } from "../cue";
import {
  createVadRecorder,
  type VadRecorder,
  type VadRecordResult,
} from "../vad-recorder";
import { ComparePanel } from "./compare-panel";

const copy = shadowingCopy.repeat;
export const MAX_ATTEMPTS = 5;
export const PASS_SCORE = 75;
export const AUTO_ADVANCE_SECONDS = 2;

export type SessionPhase =
  | "idle"
  | "playing"
  | "cue"
  | "recording"
  | "scoring"
  | "result"
  | "no_speech"
  | "error"
  | "summary";

export interface ItemOutcome {
  bestScore: number;
  attempts: number;
}

export interface RepeatSessionState {
  activeItems: PracticeItem[];
  index: number;
  phase: SessionPhase;
  handsFree: boolean;
  showVi: boolean;
  level: number;
  attempts: number;
  lastResult: AssessmentResult | null;
  errorMessage: string | null;
  quotaExceeded: boolean;
  autoCountdownSec: number | null;
  outcomes: Record<string, ItemOutcome>;
  previousScores: Record<string, number>;
  lastAttemptPreviousScore: number | null;
  savedWavItemKey: string | null;
  lastWavUrl: string | null;
  lastWavBytes: Uint8Array | null;
  savedRecordings: Record<string, SavedRecordingPair>;
  compareOpen: boolean;
}

export interface ClipPlayerLike {
  play(
    key: string,
    range: { startMs: number; endMs: number },
    options?: { playbackRate?: number; onEnded?: () => void; onError?: () => void },
  ): void;
  stop(): void;
}

export interface ScoringAdapterLike {
  assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale?: string,
    options?: AssessOptions,
  ): Promise<AssessmentResult>;
}

export interface RepeatControllerDeps {
  lessonSlug: string;
  version: number | null;
  mode: "learner" | "preview";
  levelKey?: ThresholdLevelKey;
  audioUrl: string | null;
  items: PracticeItem[];
  initialNoiseDb: number | null;
  initialPreviousScores?: Record<string, number>;
  initialSavedRecordings?: Record<string, SavedRecordingPair>;
  getClip?: () => ClipPlayerLike;
  getRecorder?: () => VadRecorder;
  getScoringAdapter?: () => ScoringAdapterLike;
  playCue?: () => Promise<void>;
  trackEvent?: typeof defaultTrack;
  createTimer?: typeof createActiveTimer;
}

const NOOP_CLIP: ClipPlayerLike = {
  play: () => undefined,
  stop: () => undefined,
};

function dbToRms(db: number | null): number | undefined {
  if (db === null || !Number.isFinite(db)) return undefined;
  return Math.pow(10, db / 20);
}

export function createRepeatController(deps: RepeatControllerDeps) {
  const playCue = deps.playCue ?? defaultPlayTurnCue;
  const trackEvent = deps.trackEvent ?? defaultTrack;
  const createTimer = deps.createTimer ?? createActiveTimer;
  const initialNoiseRms = dbToRms(deps.initialNoiseDb);

  let currentClip: ClipPlayerLike = NOOP_CLIP;
  let lazyRecorder: VadRecorder | null = null;
  let lazyScoringAdapter: ScoringAdapterLike | null = null;

  const getClip = () => (deps.getClip ? deps.getClip() : currentClip);
  const getRecorder = () => {
    if (deps.getRecorder) return deps.getRecorder();
    if (!lazyRecorder) lazyRecorder = createVadRecorder();
    return lazyRecorder;
  };
  const getScoringAdapter = () => {
    if (deps.getScoringAdapter) return deps.getScoringAdapter();
    if (!lazyScoringAdapter) lazyScoringAdapter = createClientScoringAdapter();
    return lazyScoringAdapter;
  };

  let state: RepeatSessionState = {
    activeItems: deps.items,
    index: 0,
    phase: "idle",
    handsFree: true,
    showVi: false,
    level: 0,
    attempts: 0,
    lastResult: null,
    errorMessage: null,
    quotaExceeded: false,
    autoCountdownSec: null,
    outcomes: {},
    previousScores: { ...(deps.initialPreviousScores ?? {}) },
    lastAttemptPreviousScore: null,
    savedWavItemKey: null,
    lastWavUrl: null,
    lastWavBytes: null,
    savedRecordings: { ...(deps.initialSavedRecordings ?? {}) },
    compareOpen: false,
  };

  const listeners = new Set<(next: RepeatSessionState) => void>();
  let abortController: AbortController | null = null;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  let sessionGen = 0;
  let lastWav: { wavBytes: Uint8Array; itemKey: string } | null = null;
  let activeTimer: ReturnType<typeof createActiveTimer> | null = createTimer();
  let completedTracked = false;

  function revokeWavUrl(url: string | null): void {
    if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }

  function clearLastWav(): void {
    revokeWavUrl(state.lastWavUrl);
    lastWav = null;
  }

  function storeLastWav(wavBytes: Uint8Array, itemKey: string): void {
    revokeWavUrl(state.lastWavUrl);
    lastWav = { wavBytes, itemKey };
    let nextUrl: string | null = null;
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const copyBytes = new Uint8Array(wavBytes.byteLength);
      copyBytes.set(wavBytes);
      nextUrl = URL.createObjectURL(new Blob([copyBytes], { type: "audio/wav" }));
    }
    patch({ savedWavItemKey: itemKey, lastWavUrl: nextUrl, lastWavBytes: wavBytes });
  }

  function patch(partial: Partial<RepeatSessionState>): void {
    state = { ...state, ...partial };
    for (const listener of listeners) {
      listener(state);
    }
  }

  function currentItem(): PracticeItem | null {
    return state.activeItems[state.index] ?? null;
  }

  function clearCountdown(): void {
    if (countdownTimer !== null) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (state.autoCountdownSec !== null) {
      patch({ autoCountdownSec: null });
    }
  }

  function stopAllActivity(): void {
    sessionGen++;
    clearCountdown();
    getClip().stop();
    getRecorder().cancel();
    abortController?.abort();
    abortController = null;
    if (state.level !== 0) {
      patch({ level: 0 });
    }
  }

  function startAutoCountdown(): void {
    clearCountdown();
    let remaining = AUTO_ADVANCE_SECONDS;
    patch({ autoCountdownSec: remaining });
    countdownTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        goNext();
      } else {
        patch({ autoCountdownSec: remaining });
      }
    }, 1000);
  }

  async function scoreWav(wavBytes: Uint8Array, item: PracticeItem, gen: number): Promise<void> {
    abortController?.abort();
    const controller = new AbortController();
    abortController = controller;

    patch({ phase: "scoring", errorMessage: null });

    try {
      const result = await getScoringAdapter().assess(wavBytes, item.text, "en-US", {
        signal: controller.signal,
        level: deps.levelKey ?? "default",
        ...(deps.mode === "learner"
          ? {
              persist: {
                lessonSlug: deps.lessonSlug,
                segmentId: item.segmentId,
                mode: "repeat" as const,
                chunkIndex: item.chunkIndex,
                chunkTotal: item.chunkTotal,
              },
            }
          : {}),
      });

      if (gen !== sessionGen || controller.signal.aborted) return;

      const existing = state.outcomes[item.key];
      const previousForItem = state.previousScores[item.key] ?? null;
      const nextAttempts = Math.min(MAX_ATTEMPTS, state.attempts + 1);
      patch({
        attempts: nextAttempts,
        lastResult: result,
        lastAttemptPreviousScore: previousForItem,
        previousScores: {
          ...state.previousScores,
          [item.key]: result.overall,
        },
        outcomes: {
          ...state.outcomes,
          [item.key]: {
            bestScore: existing ? Math.max(existing.bestScore, result.overall) : result.overall,
            attempts: (existing?.attempts ?? 0) + 1,
          },
        },
        ...(result.savedRecordings
          ? {
              savedRecordings: {
                ...state.savedRecordings,
                [item.key]: result.savedRecordings,
              },
            }
          : {}),
        phase: "result",
      });

      if (deps.mode === "learner" && deps.version !== null) {
        trackEvent("sentence_recorded", {
          lesson_slug: deps.lessonSlug,
          lesson_version: deps.version,
          mode: "repeat",
          score: result.overall,
        });
      }

      if (result.overall >= PASS_SCORE && state.handsFree) {
        startAutoCountdown();
      }
    } catch (err) {
      if (gen !== sessionGen || controller.signal.aborted) return;
      if (err instanceof ScoringError && err.code === "quota_exceeded") {
        patch({ quotaExceeded: true, phase: "idle" });
        return;
      }
      patch({
        errorMessage: err instanceof Error && err.message ? err.message : copy.states.scoreError,
        phase: "error",
      });
    }
  }

  async function handleRecordingFinished(
    rec: VadRecordResult,
    item: PracticeItem,
    gen: number,
  ): Promise<void> {
    if (gen !== sessionGen) return;
    patch({ level: 0 });

    if (!rec.hadSpeech || rec.wavBytes.byteLength === 0) {
      patch({ phase: "no_speech" });
      return;
    }

    storeLastWav(rec.wavBytes, item.key);

    if (state.quotaExceeded) {
      patch({ phase: "idle" });
      return;
    }

    await scoreWav(rec.wavBytes, item, gen);
  }

  async function beginCueAndRecord(item: PracticeItem, gen: number): Promise<void> {
    if (gen !== sessionGen) return;
    patch({ phase: "cue", errorMessage: null });
    await playCue();
    if (gen !== sessionGen) return;

    try {
      const recorder = getRecorder();
      patch({ phase: "recording" });
      await recorder.start({
        sentenceDurationMs: Math.max(500, item.endMs - item.startMs),
        autoStop: state.handsFree,
        initialNoiseRms,
        onLevel: (v) => {
          if (gen === sessionGen) patch({ level: v });
        },
        onAutoStop: (rec) => {
          void handleRecordingFinished(rec, item, gen);
        },
      });
    } catch {
      if (gen !== sessionGen) return;
      patch({ errorMessage: copy.states.micError, phase: "error" });
    }
  }

  function startItemCycle(item: PracticeItem, playbackRate = 1): void {
    stopAllActivity();
    const gen = sessionGen;
    patch({ errorMessage: null, compareOpen: false });

    if (!deps.audioUrl) {
      void beginCueAndRecord(item, gen);
      return;
    }

    patch({ phase: "playing" });
    getClip().play(
      `repeat-${item.key}-${gen}`,
      { startMs: item.startMs, endMs: item.endMs },
      {
        playbackRate,
        onEnded: () => {
          if (gen !== sessionGen) return;
          if (state.handsFree) {
            void beginCueAndRecord(item, gen);
          } else {
            patch({ phase: "idle" });
          }
        },
        onError: () => {
          if (gen !== sessionGen) return;
          patch({ errorMessage: copy.states.audioError, phase: "error" });
        },
      },
    );
  }

  function goNext(): void {
    stopAllActivity();
    if (state.index + 1 >= state.activeItems.length) {
      patch({ phase: "summary", compareOpen: false });
      if (deps.mode === "learner" && deps.version !== null && !completedTracked) {
        completedTracked = true;
        trackEvent("step_completed", {
          lesson_slug: deps.lessonSlug,
          lesson_version: deps.version,
          step: "shadowing",
          active_ms: activeTimer?.stop() ?? 0,
        });
      }
      return;
    }

    const nextIndex = state.index + 1;
    const nextItem = state.activeItems[nextIndex];
    clearLastWav();
    patch({
      index: nextIndex,
      attempts: 0,
      lastResult: null,
      lastAttemptPreviousScore: null,
      errorMessage: null,
      showVi: false,
      savedWavItemKey: null,
      lastWavUrl: null,
      lastWavBytes: null,
      compareOpen: false,
    });

    if (nextItem && state.handsFree) {
      startItemCycle(nextItem, 1);
    } else {
      patch({ phase: "idle" });
    }
  }

  function toggleHandsFree(): void {
    const next = !state.handsFree;
    patch({ handsFree: next });
    if (!next) {
      clearCountdown();
      getRecorder().setAutoStop(false);
    } else {
      getRecorder().setAutoStop(true);
    }
  }

  function toggleVi(): void {
    patch({ showVi: !state.showVi });
  }

  function handleReplay(playbackRate: 1 | 0.75): void {
    const item = currentItem();
    if (!item || !deps.audioUrl) return;

    clearCountdown();
    abortController?.abort();
    abortController = null;
    getRecorder().cancel();
    sessionGen++;
    const gen = sessionGen;

    const wasBusy =
      state.phase === "playing" ||
      state.phase === "cue" ||
      state.phase === "recording" ||
      state.phase === "scoring";

    patch({
      level: 0,
      errorMessage: null,
      compareOpen: false,
      ...(wasBusy ? { phase: "playing" as const } : {}),
    });

    getClip().play(
      `replay-${item.key}-${playbackRate}-${gen}`,
      { startMs: item.startMs, endMs: item.endMs },
      {
        playbackRate,
        onEnded: wasBusy
          ? () => {
              if (gen === sessionGen) patch({ phase: "idle" });
            }
          : undefined,
        onError: () => {
          if (gen === sessionGen) {
            patch({ errorMessage: copy.states.audioError, phase: "error" });
          }
        },
      },
    );
  }

  function handleManualRecord(): void {
    const item = currentItem();
    if (!item || state.attempts >= MAX_ATTEMPTS) return;
    stopAllActivity();
    patch({ compareOpen: false });
    const gen = sessionGen;
    void beginCueAndRecord(item, gen);
  }

  async function handleStopRecording(): Promise<void> {
    const item = currentItem();
    if (!item || state.phase !== "recording") return;
    const gen = sessionGen;
    const rec = await getRecorder().stop();
    await handleRecordingFinished(rec, item, gen);
  }

  function handleRetry(): void {
    const item = currentItem();
    if (!item || state.attempts >= MAX_ATTEMPTS) return;
    startItemCycle(item, 1);
  }

  function handleRescore(): void {
    const item = currentItem();
    if (!item || !lastWav || lastWav.itemKey !== item.key) return;
    clearCountdown();
    const gen = ++sessionGen;
    void scoreWav(lastWav.wavBytes, item, gen);
  }

  function openCompare(): void {
    clearCountdown();
    getClip().stop();
    getRecorder().cancel();
    patch({ compareOpen: true });
  }

  function closeCompare(): void {
    patch({ compareOpen: false });
  }

  function handleRestartWith(nextList: PracticeItem[]): void {
    stopAllActivity();
    clearLastWav();
    patch({
      activeItems: nextList,
      index: 0,
      attempts: 0,
      lastResult: null,
      lastAttemptPreviousScore: null,
      errorMessage: null,
      showVi: false,
      savedWavItemKey: null,
      lastWavUrl: null,
      lastWavBytes: null,
      compareOpen: false,
      phase: "idle",
    });
  }

  function handleVisibilityHidden(): void {
    stopAllActivity();
    if (
      state.phase === "playing" ||
      state.phase === "cue" ||
      state.phase === "recording" ||
      state.phase === "scoring"
    ) {
      patch({ phase: "idle" });
    }
  }

  function dispose(): void {
    stopAllActivity();
    clearLastWav();
    activeTimer?.stop();
    activeTimer = null;
    listeners.clear();
  }

  return {
    setClip(nextClip: ClipPlayerLike) {
      currentClip = nextClip;
    },
    getState: () => state,
    subscribe(listener: (next: RepeatSessionState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    startCurrent: () => {
      const item = currentItem();
      if (item && state.attempts < MAX_ATTEMPTS) startItemCycle(item, 1);
    },
    toggleHandsFree,
    toggleVi,
    clearCountdown,
    handleReplay,
    handleManualRecord,
    handleStopRecording,
    handleRetry,
    handleRescore,
    handleRestartWith,
    openCompare,
    closeCompare,
    goNext,
    stopAllActivity,
    handleVisibilityHidden,
    dispose,
  };
}

export function RepeatSession({
  lessonSlug,
  version,
  mode,
  audioUrl,
  items,
  initialNoiseDb,
  learnerLevel = null,
  speechThresholds,
  initialPreviousScores,
  initialSavedRecordings,
  onExit,
}: {
  lessonSlug: string;
  version: number | null;
  mode: "learner" | "preview";
  audioUrl: string | null;
  items: PracticeItem[];
  initialNoiseDb: number | null;
  learnerLevel?: CefrLevel | null;
  speechThresholds?: SpeechColorThresholds;
  initialPreviousScores?: Record<string, number>;
  initialSavedRecordings?: Record<string, SavedRecordingPair>;
  onExit: () => void;
}) {
  const reduced = useReducedMotion();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);
  const { levelKey, threshold } = resolveClientThresholds(speechThresholds, learnerLevel);

  const [controller] = useState(() =>
    createRepeatController({
      lessonSlug,
      version,
      mode,
      levelKey,
      audioUrl,
      items,
      initialNoiseDb,
      initialPreviousScores,
      initialSavedRecordings,
    }),
  );

  useEffect(() => {
    controller.setClip(clip);
  }, [clip, controller]);

  const [state, setState] = useState<RepeatSessionState>(() => controller.getState());

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        controller.handleVisibilityHidden();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
      controller.dispose();
    };
  }, [controller]);

  const {
    activeItems,
    index,
    phase,
    handsFree,
    showVi,
    level,
    attempts,
    lastResult,
    errorMessage,
    quotaExceeded,
    autoCountdownSec,
    outcomes,
    lastAttemptPreviousScore,
    savedWavItemKey,
    lastWavUrl,
    lastWavBytes,
    savedRecordings,
    compareOpen,
  } = state;

  const currentItem = activeItems[index] ?? null;

  if (activeItems.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <StateNotice>{copy.emptyQueue}</StateNotice>
        <div>
          <Button tone="outlineInk" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {copy.back}
          </Button>
        </div>
      </div>
    );
  }

  if (phase === "summary") {
    const scoredItems = activeItems
      .map((item) => ({ item, outcome: outcomes[item.key] }))
      .filter((entry) => entry.outcome !== undefined);
    const avgScore =
      scoredItems.length > 0
        ? Math.round(
            scoredItems.reduce((sum, entry) => sum + (entry.outcome?.bestScore ?? 0), 0) /
              scoredItems.length,
          )
        : null;
    const passedCount = scoredItems.filter((e) => (e.outcome?.bestScore ?? 0) >= PASS_SCORE).length;
    const failedItems = activeItems.filter((item) => {
      const outcome = outcomes[item.key];
      return outcome !== undefined && outcome.bestScore < PASS_SCORE;
    });

    return (
      <div className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-5 sm:p-6">
        <h3 className="font-display text-2xl font-bold text-ink">{copy.summary.title}</h3>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-mist/60 p-4">
            <p className="text-xs font-semibold text-ink-soft">{copy.summary.practicedLabel}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              {scoredItems.length}/{activeItems.length}
            </p>
          </div>
          <div className="rounded-2xl bg-mist/60 p-4">
            <p className="text-xs font-semibold text-ink-soft">{copy.summary.avgScoreLabel}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              {avgScore !== null ? copy.scoreValue(avgScore) : copy.summary.noScore}
            </p>
          </div>
          <div className="rounded-2xl bg-mist/60 p-4">
            <p className="text-xs font-semibold text-ink-soft">{copy.summary.passedLabel}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-good">{passedCount}</p>
          </div>
        </div>

        {failedItems.length > 0 ? (
          <div className="flex flex-col gap-3">
            <h4 className="text-base font-semibold text-ink">{copy.summary.needPracticeTitle}</h4>
            <ul className="flex flex-col gap-2">
              {failedItems.map((item) => (
                <li
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-mist/40 px-4 py-3"
                >
                  <span lang="en" className="text-sm font-medium text-ink">
                    {item.text}
                  </span>
                  <span className="rounded-full bg-warn/15 px-3 py-1 text-xs font-semibold text-warn">
                    {copy.scoreValue(outcomes[item.key]?.bestScore ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : scoredItems.length > 0 ? (
          <p className="text-sm font-semibold text-good">{copy.summary.allPassedNote}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          {failedItems.length > 0 ? (
            <Button tone="blue" onClick={() => controller.handleRestartWith(failedItems)}>
              {copy.summary.retryFailed}
            </Button>
          ) : null}
          <Button tone="mist" onClick={() => controller.handleRestartWith(items)}>
            <RotateCcw className="size-4" aria-hidden="true" />
            {copy.summary.restartAll}
          </Button>
          <Button tone="outlineInk" onClick={onExit}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {copy.summary.backToModes}
          </Button>
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const isLastItem = index + 1 >= activeItems.length;
  const reachedLimit = attempts >= MAX_ATTEMPTS;
  const canRescore = phase === "error" && savedWavItemKey === currentItem.key;
  const sourceBadgeClass =
    currentItem.source === "missed"
      ? "bg-tangerine/15 text-ink"
      : currentItem.source === "focus"
        ? "bg-azure/10 text-azure"
        : "bg-mist text-ink-soft";

  return (
    <div className="flex flex-col gap-5">
      {audioUrl ? <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            controller.stopAllActivity();
            onExit();
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:bg-mist/60"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {copy.back}
        </button>

        <button
          type="button"
          aria-pressed={handsFree}
          onClick={controller.toggleHandsFree}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
            handsFree
              ? "border-azure bg-azure/10 text-azure"
              : "border-ink/15 bg-white text-ink-soft"
          }`}
        >
          <span
            aria-hidden="true"
            className={`size-2.5 rounded-full ${handsFree ? "bg-azure" : "bg-ink/30"}`}
          />
          {handsFree ? copy.handsFree : copy.manual}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
        <span>{copy.progress(index + 1, activeItems.length)}</span>
        {currentItem.kind === "chunk" ? (
          <span className="rounded-full bg-sun/40 px-2.5 py-0.5 text-xs font-semibold text-ink">
            {copy.chunkBadge(currentItem.chunkIndex + 1, currentItem.chunkTotal)}
          </span>
        ) : currentItem.chunkTotal > 1 ? (
          <span className="rounded-full bg-sun/40 px-2.5 py-0.5 text-xs font-semibold text-ink">
            {copy.fullSentenceBadge}
          </span>
        ) : null}
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-ink">
          {copy.attemptBadge(attempts, MAX_ATTEMPTS)}
        </span>
      </div>

      {mode === "preview" ? <StateNotice>{copy.previewNotice}</StateNotice> : null}
      {quotaExceeded ? <StateNotice>{copy.quotaNotice}</StateNotice> : null}

      <motion.div
        key={currentItem.key}
        initial={{ opacity: 0, y: reduced ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.15 } : { type: "spring", bounce: 0, duration: 0.25 }}
        className="flex flex-col gap-5 rounded-2xl border border-ink/10 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${sourceBadgeClass}`}>
            {copy.sourceBadges[currentItem.source]}
          </span>
          <span className="text-xs font-semibold text-ink-soft">{currentItem.speakerLabel}</span>
        </div>

        <p lang="en" className="text-xl font-semibold leading-relaxed text-ink sm:text-2xl">
          “{currentItem.text}”
        </p>

        {currentItem.vi ? (
          <div>
            <button
              type="button"
              aria-expanded={showVi}
              onClick={controller.toggleVi}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-azure hover:underline"
            >
              {showVi ? copy.hideVi : copy.showVi}
              {showVi ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </button>
            {showVi ? <p className="mt-1 text-sm text-ink-soft">{currentItem.vi}</p> : null}
          </div>
        ) : null}

        {audioUrl ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button tone="mist" onClick={() => controller.handleReplay(1)}>
              <Volume2 className="size-4" aria-hidden="true" />
              {copy.replay}
            </Button>
            <Button tone="outlineInk" onClick={() => controller.handleReplay(0.75)}>
              <Volume2 className="size-4" aria-hidden="true" />
              {copy.replaySlow}
            </Button>
          </div>
        ) : null}

        {/* Vùng trạng thái trực tiếp */}
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-3 rounded-2xl bg-mist/60 p-4"
        >
          {phase === "idle" ? (
            <p className="text-sm font-semibold text-ink-soft">{copy.states.idle}</p>
          ) : phase === "playing" ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-azure">
              <Volume2 className="size-4 shrink-0" aria-hidden="true" />
              {copy.states.playing}
            </p>
          ) : phase === "cue" ? (
            <p className="text-sm font-semibold text-azure">{copy.states.cue}</p>
          ) : phase === "recording" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-bad">
                  <span className="size-2.5 rounded-full bg-bad" aria-hidden="true" />
                  {handsFree ? copy.states.recording : copy.states.recordingManual}
                </p>
                {handsFree ? (
                  <span className="text-xs text-ink-soft">{copy.states.recordingHint}</span>
                ) : null}
              </div>
              <div className="flex h-7 items-end gap-1.5" aria-hidden="true">
                {[0.55, 0.9, 1, 0.75, 0.95, 0.6].map((weight, i) => {
                  const scaled = Math.max(0.25, Math.min(1, weight * (0.35 + level * 0.9)));
                  return (
                    <span
                      key={i}
                      style={{
                        transform: `scaleY(${scaled.toFixed(2)})`,
                        animationDelay: `${i * 90}ms`,
                      }}
                      className={`h-full w-1.5 origin-bottom rounded-full bg-azure ${
                        reduced ? "" : "animate-wave"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ) : phase === "scoring" ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-azure">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {copy.states.scoring}
            </p>
          ) : phase === "no_speech" ? (
            <p className="text-sm font-semibold text-warn">{copy.states.noSpeech}</p>
          ) : phase === "error" ? (
            <p className="text-sm font-semibold text-bad">
              {errorMessage ?? copy.states.scoreError}
            </p>
          ) : phase === "result" && lastResult ? (
            <div className="flex flex-col gap-3">
              <PronunciationFeedback
                result={lastResult}
                threshold={threshold}
                levelKey={levelKey}
                previousScore={lastAttemptPreviousScore}
                referenceAudioUrl={compareOpen ? null : audioUrl}
                referenceWords={currentItem.words}
                userAudioUrl={compareOpen ? null : lastWavUrl}
                passScore={PASS_SCORE}
                onRetrySentence={reachedLimit ? undefined : controller.handleRetry}
                headerRight={
                  autoCountdownSec !== null ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-ink-soft">
                        {copy.autoNext(autoCountdownSec)}
                      </span>
                      <button
                        type="button"
                        onClick={controller.clearCountdown}
                        className="inline-flex min-h-11 items-center gap-1 rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-mist"
                      >
                        <Pause className="size-3.5" aria-hidden="true" />
                        {copy.pauseAuto}
                      </button>
                    </div>
                  ) : null
                }
              />
              {audioUrl || lastWavUrl || lastResult.attemptId ? (
                <div className="flex flex-wrap items-center gap-2">
                  {audioUrl || lastWavUrl ? (
                    <Button
                      tone={lastResult.overall < PASS_SCORE ? "blue" : "mist"}
                      aria-expanded={compareOpen}
                      onClick={compareOpen ? controller.closeCompare : controller.openCompare}
                    >
                      <ArrowLeftRight className="size-4" aria-hidden="true" />
                      {copy.compare.openButton}
                    </Button>
                  ) : null}
                  {lastResult.attemptId ? (
                    <ScoreReportPanel
                      key={lastResult.attemptId}
                      attemptId={lastResult.attemptId}
                      onOpen={controller.clearCountdown}
                    />
                  ) : null}
                </div>
              ) : null}
              <AnimatePresence>
                {compareOpen ? (
                  <ComparePanel
                    referenceAudioUrl={audioUrl}
                    referenceRange={{ startMs: currentItem.startMs, endMs: currentItem.endMs }}
                    referenceWords={currentItem.words ?? []}
                    latestAudioUrl={lastWavUrl}
                    latestWavBytes={lastWavBytes}
                    latestResult={lastResult}
                    savedRecordings={savedRecordings[currentItem.key] ?? null}
                    threshold={threshold}
                    autoPlayOnMount
                    onClose={controller.closeCompare}
                  />
                ) : null}
              </AnimatePresence>
              {reachedLimit ? (
                <p className="text-xs font-semibold text-ink-soft">{copy.attemptLimitReached}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Thanh hành động chính */}
        <div className="flex flex-wrap items-center gap-3">
          {phase === "idle" ? (
            <>
              <Button tone="blue" disabled={reachedLimit} onClick={controller.startCurrent}>
                {copy.startSentence}
              </Button>
              {!handsFree ? (
                <Button tone="orange" disabled={reachedLimit} onClick={controller.handleManualRecord}>
                  <Mic className="size-4" aria-hidden="true" />
                  {copy.record}
                </Button>
              ) : null}
            </>
          ) : null}

          {phase === "playing" && !handsFree ? (
            <Button tone="orange" disabled={reachedLimit} onClick={controller.handleManualRecord}>
              <Mic className="size-4" aria-hidden="true" />
              {copy.record}
            </Button>
          ) : null}

          {phase === "recording" ? (
            <Button tone="orange" onClick={() => void controller.handleStopRecording()}>
              <Square className="size-4" aria-hidden="true" />
              {copy.stopRecord}
            </Button>
          ) : null}

          {phase === "no_speech" ? (
            <Button tone="blue" onClick={controller.startCurrent}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {copy.retry}
            </Button>
          ) : null}

          {phase === "error" ? (
            <>
              {canRescore ? (
                <Button tone="blue" onClick={controller.handleRescore}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {copy.rescore}
                </Button>
              ) : null}
              <Button
                tone={canRescore ? "mist" : "blue"}
                disabled={reachedLimit}
                onClick={controller.handleRetry}
              >
                {copy.retry}
              </Button>
              {!canRescore ? (
                <Button tone="orange" disabled={reachedLimit} onClick={controller.handleManualRecord}>
                  <Mic className="size-4" aria-hidden="true" />
                  {copy.record}
                </Button>
              ) : null}
            </>
          ) : null}

          {phase === "result" ? (
            <Button
              tone={lastResult && lastResult.overall < PASS_SCORE ? "blue" : "mist"}
              disabled={reachedLimit}
              onClick={controller.handleRetry}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {copy.retry} ({attempts}/{MAX_ATTEMPTS})
            </Button>
          ) : null}

          <Button
            tone={phase === "result" && lastResult && lastResult.overall >= PASS_SCORE ? "blue" : "outlineInk"}
            disabled={phase === "scoring"}
            onClick={controller.goNext}
          >
            {isLastItem ? copy.finish : copy.next}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
