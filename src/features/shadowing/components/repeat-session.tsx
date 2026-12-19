"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  Pause,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { shadowingCopy } from "@/content/shadowing";
import { StateNotice } from "@/features/admin/components/state-notice";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import { createActiveTimer } from "@/lib/analytics/active-timer";
import { track } from "@/lib/analytics/track";
import { createClientScoringAdapter } from "@/lib/scoring/client";
import { ScoringError, type AssessmentResult } from "@/lib/scoring/types";
import type { PracticeItem } from "../chunks";
import { playTurnCue } from "../cue";
import { createVadRecorder, type VadRecordResult } from "../vad-recorder";
import { RepeatWordList } from "./repeat-word-list";

const copy = shadowingCopy.repeat;
const MAX_ATTEMPTS = 5;
const PASS_SCORE = 75;
const AUTO_ADVANCE_SECONDS = 2;

type SessionPhase =
  | "idle"
  | "playing"
  | "cue"
  | "recording"
  | "scoring"
  | "result"
  | "no_speech"
  | "error"
  | "summary";

interface ItemOutcome {
  bestScore: number;
  attempts: number;
}

function dbToRms(db: number | null): number | undefined {
  if (db === null || !Number.isFinite(db)) return undefined;
  return Math.pow(10, db / 20);
}

export function RepeatSession({
  lessonSlug,
  version,
  mode,
  audioUrl,
  items,
  initialNoiseDb,
  onExit,
}: {
  lessonSlug: string;
  version: number | null;
  mode: "learner" | "preview";
  audioUrl: string | null;
  items: PracticeItem[];
  initialNoiseDb: number | null;
  onExit: () => void;
}) {
  const [activeItems, setActiveItems] = useState<PracticeItem[]>(items);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [handsFree, setHandsFree] = useState(true);
  const [showVi, setShowVi] = useState(false);
  const [level, setLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [lastResult, setLastResult] = useState<AssessmentResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [autoCountdownSec, setAutoCountdownSec] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, ItemOutcome>>({});
  const [savedWavItemKey, setSavedWavItemKey] = useState<string | null>(null);

  const reduced = useReducedMotion();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);

  const vadRecorderRef = useRef<ReturnType<typeof createVadRecorder> | null>(null);
  const scoringAdapterRef = useRef<ReturnType<typeof createClientScoringAdapter> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionGenRef = useRef(0);
  const handsFreeRef = useRef(handsFree);
  const quotaExceededRef = useRef(quotaExceeded);
  const lastWavRef = useRef<{ wavBytes: Uint8Array; itemKey: string } | null>(null);
  const activeTimerRef = useRef<ReturnType<typeof createActiveTimer> | null>(null);
  const completedTrackedRef = useRef(false);

  const getRecorder = useCallback(() => {
    if (!vadRecorderRef.current) {
      vadRecorderRef.current = createVadRecorder();
    }
    return vadRecorderRef.current;
  }, []);

  const getScoringAdapter = useCallback(() => {
    if (!scoringAdapterRef.current) {
      scoringAdapterRef.current = createClientScoringAdapter();
    }
    return scoringAdapterRef.current;
  }, []);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    quotaExceededRef.current = quotaExceeded;
  }, [quotaExceeded]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setAutoCountdownSec(null);
  }, []);

  const stopAllActivity = useCallback(() => {
    sessionGenRef.current++;
    clearCountdown();
    clip.stop();
    vadRecorderRef.current?.cancel();
    abortRef.current?.abort();
    abortRef.current = null;
    setLevel(0);
  }, [clearCountdown, clip]);

  useEffect(() => {
    activeTimerRef.current = createActiveTimer();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopAllActivity();
        setPhase((prev) =>
          prev === "playing" || prev === "cue" || prev === "recording" || prev === "scoring"
            ? "idle"
            : prev,
        );
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopAllActivity();
      activeTimerRef.current?.stop();
    };
  }, [stopAllActivity]);

  const currentItem = activeItems[index] ?? null;
  const initialNoiseRms = useMemo(() => dbToRms(initialNoiseDb), [initialNoiseDb]);

  const goNextRef = useRef<() => void>(() => undefined);

  const startAutoCountdown = useCallback(() => {
    clearCountdown();
    let remaining = AUTO_ADVANCE_SECONDS;
    setAutoCountdownSec(remaining);
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearCountdown();
        goNextRef.current();
      } else {
        setAutoCountdownSec(remaining);
      }
    }, 1000);
  }, [clearCountdown]);

  const scoreWav = useCallback(
    async (wavBytes: Uint8Array, item: PracticeItem, gen: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setPhase("scoring");
      setErrorMessage(null);

      try {
        const adapter = getScoringAdapter();
        const result = await adapter.assess(wavBytes, item.text, "en-US", {
          signal: controller.signal,
          ...(mode === "learner"
            ? {
                persist: {
                  lessonSlug,
                  segmentId: item.segmentId,
                  mode: "repeat" as const,
                  chunkIndex: item.chunkIndex,
                  chunkTotal: item.chunkTotal,
                },
              }
            : {}),
        });

        if (gen !== sessionGenRef.current || controller.signal.aborted) return;

        setAttempts((prev) => Math.min(MAX_ATTEMPTS, prev + 1));
        setLastResult(result);
        setOutcomes((prev) => {
          const existing = prev[item.key];
          return {
            ...prev,
            [item.key]: {
              bestScore: existing ? Math.max(existing.bestScore, result.overall) : result.overall,
              attempts: (existing?.attempts ?? 0) + 1,
            },
          };
        });
        setPhase("result");

        if (mode === "learner" && version !== null) {
          track("sentence_recorded", {
            lesson_slug: lessonSlug,
            lesson_version: version,
            mode: "repeat",
            score: result.overall,
          });
        }

        if (result.overall >= PASS_SCORE && handsFreeRef.current) {
          startAutoCountdown();
        }
      } catch (err) {
        if (gen !== sessionGenRef.current || controller.signal.aborted) return;
        if (err instanceof ScoringError && err.code === "quota_exceeded") {
          setQuotaExceeded(true);
          setPhase("idle");
          return;
        }
        setErrorMessage(err instanceof Error && err.message ? err.message : copy.states.scoreError);
        setPhase("error");
      }
    },
    [getScoringAdapter, lessonSlug, mode, startAutoCountdown, version],
  );

  const handleRecordingFinished = useCallback(
    async (rec: VadRecordResult, item: PracticeItem, gen: number) => {
      if (gen !== sessionGenRef.current) return;
      setLevel(0);

      if (!rec.hadSpeech || rec.wavBytes.byteLength === 0) {
        setPhase("no_speech");
        return;
      }

      lastWavRef.current = { wavBytes: rec.wavBytes, itemKey: item.key };
      setSavedWavItemKey(item.key);

      if (quotaExceededRef.current) {
        setPhase("idle");
        return;
      }

      await scoreWav(rec.wavBytes, item, gen);
    },
    [scoreWav],
  );

  const beginCueAndRecord = useCallback(
    async (item: PracticeItem, gen: number) => {
      if (gen !== sessionGenRef.current) return;
      setPhase("cue");
      setErrorMessage(null);
      await playTurnCue();
      if (gen !== sessionGenRef.current) return;

      try {
        const recorder = getRecorder();
        setPhase("recording");
        await recorder.start({
          sentenceDurationMs: Math.max(500, item.endMs - item.startMs),
          autoStop: handsFreeRef.current,
          initialNoiseRms,
          onLevel: (v) => {
            if (gen === sessionGenRef.current) setLevel(v);
          },
          onAutoStop: (rec) => {
            void handleRecordingFinished(rec, item, gen);
          },
        });
      } catch {
        if (gen !== sessionGenRef.current) return;
        setErrorMessage(copy.states.micError);
        setPhase("error");
      }
    },
    [getRecorder, handleRecordingFinished, initialNoiseRms],
  );

  const startItemCycle = useCallback(
    (item: PracticeItem, playbackRate = 1) => {
      stopAllActivity();
      const gen = sessionGenRef.current;
      setErrorMessage(null);

      if (!audioUrl) {
        void beginCueAndRecord(item, gen);
        return;
      }

      setPhase("playing");
      clip.play(
        `repeat-${item.key}-${gen}`,
        { startMs: item.startMs, endMs: item.endMs },
        {
          playbackRate,
          onEnded: () => {
            if (gen !== sessionGenRef.current) return;
            if (handsFreeRef.current) {
              void beginCueAndRecord(item, gen);
            } else {
              setPhase("idle");
            }
          },
        },
      );
    },
    [audioUrl, beginCueAndRecord, clip, stopAllActivity],
  );

  const goNext = useCallback(() => {
    stopAllActivity();
    if (index + 1 >= activeItems.length) {
      setPhase("summary");
      if (mode === "learner" && version !== null && !completedTrackedRef.current) {
        completedTrackedRef.current = true;
        track("step_completed", {
          lesson_slug: lessonSlug,
          lesson_version: version,
          step: "shadowing",
          active_ms: activeTimerRef.current?.stop() ?? 0,
        });
      }
      return;
    }

    const nextIndex = index + 1;
    const nextItem = activeItems[nextIndex];
    setIndex(nextIndex);
    setAttempts(0);
    setLastResult(null);
    setErrorMessage(null);
    setShowVi(false);
    lastWavRef.current = null;
    setSavedWavItemKey(null);

    if (nextItem && handsFreeRef.current) {
      startItemCycle(nextItem, 1);
    } else {
      setPhase("idle");
    }
  }, [activeItems, index, lessonSlug, mode, startItemCycle, stopAllActivity, version]);

  useEffect(() => {
    goNextRef.current = goNext;
  }, [goNext]);

  const handleToggleHandsFree = () => {
    const next = !handsFree;
    setHandsFree(next);
    handsFreeRef.current = next;
    if (!next) {
      clearCountdown();
      vadRecorderRef.current?.setAutoStop(false);
    } else {
      vadRecorderRef.current?.setAutoStop(true);
    }
  };

  const handleReplay = (playbackRate: 1 | 0.75) => {
    if (!currentItem || !audioUrl) return;
    clearCountdown();
    if (phase === "recording") {
      vadRecorderRef.current?.cancel();
      setLevel(0);
    }
    sessionGenRef.current++;
    const gen = sessionGenRef.current;
    clip.play(
      `replay-${currentItem.key}-${playbackRate}-${gen}`,
      { startMs: currentItem.startMs, endMs: currentItem.endMs },
      { playbackRate },
    );
  };

  const handleManualRecord = () => {
    if (!currentItem) return;
    stopAllActivity();
    const gen = sessionGenRef.current;
    void beginCueAndRecord(currentItem, gen);
  };

  const handleStopRecording = async () => {
    if (!currentItem || phase !== "recording") return;
    const gen = sessionGenRef.current;
    const rec = await getRecorder().stop();
    await handleRecordingFinished(rec, currentItem, gen);
  };

  const handleRetry = () => {
    if (!currentItem || attempts >= MAX_ATTEMPTS) return;
    startItemCycle(currentItem, 1);
  };

  const handleRescore = () => {
    if (!currentItem || !lastWavRef.current || lastWavRef.current.itemKey !== currentItem.key) {
      return;
    }
    clearCountdown();
    const gen = ++sessionGenRef.current;
    void scoreWav(lastWavRef.current.wavBytes, currentItem, gen);
  };

  const handleRestartWith = (nextList: PracticeItem[]) => {
    stopAllActivity();
    setActiveItems(nextList);
    setIndex(0);
    setAttempts(0);
    setLastResult(null);
    setErrorMessage(null);
    setShowVi(false);
    lastWavRef.current = null;
    setSavedWavItemKey(null);
    setPhase("idle");
  };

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
            <Button tone="blue" onClick={() => handleRestartWith(failedItems)}>
              {copy.summary.retryFailed}
            </Button>
          ) : null}
          <Button tone="mist" onClick={() => handleRestartWith(items)}>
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
            stopAllActivity();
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
          onClick={handleToggleHandsFree}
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
              onClick={() => setShowVi((prev) => !prev)}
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
            <Button tone="mist" onClick={() => handleReplay(1)}>
              <Volume2 className="size-4" aria-hidden="true" />
              {copy.replay}
            </Button>
            <Button tone="outlineInk" onClick={() => handleReplay(0.75)}>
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
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-3">
                  <span className="font-display text-3xl font-extrabold text-ink">
                    {copy.scoreValue(lastResult.overall)}
                  </span>
                  {lastResult.overall >= PASS_SCORE ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-3 py-1 text-xs font-semibold text-good">
                      <Check className="size-3.5" aria-hidden="true" />
                      {copy.passLabel}
                    </span>
                  ) : (
                    <span className="text-sm font-semibold text-warn">{copy.retryHint}</span>
                  )}
                </div>
                {autoCountdownSec !== null ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-ink-soft">
                      {copy.autoNext(autoCountdownSec)}
                    </span>
                    <button
                      type="button"
                      onClick={clearCountdown}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full border border-ink/15 bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-mist"
                    >
                      <Pause className="size-3.5" aria-hidden="true" />
                      {copy.pauseAuto}
                    </button>
                  </div>
                ) : null}
              </div>
              <RepeatWordList words={lastResult.words} />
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
              <Button
                tone="blue"
                disabled={reachedLimit}
                onClick={() => startItemCycle(currentItem, 1)}
              >
                {copy.startSentence}
              </Button>
              {!handsFree ? (
                <Button tone="orange" disabled={reachedLimit} onClick={handleManualRecord}>
                  <Mic className="size-4" aria-hidden="true" />
                  {copy.record}
                </Button>
              ) : null}
            </>
          ) : null}

          {phase === "playing" && !handsFree ? (
            <Button tone="orange" disabled={reachedLimit} onClick={handleManualRecord}>
              <Mic className="size-4" aria-hidden="true" />
              {copy.record}
            </Button>
          ) : null}

          {phase === "recording" ? (
            <Button tone="orange" onClick={() => void handleStopRecording()}>
              <Square className="size-4" aria-hidden="true" />
              {copy.stopRecord}
            </Button>
          ) : null}

          {phase === "no_speech" ? (
            <Button tone="blue" onClick={() => startItemCycle(currentItem, 1)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {copy.retry}
            </Button>
          ) : null}

          {phase === "error" ? (
            <>
              {canRescore ? (
                <Button tone="blue" onClick={handleRescore}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  {copy.rescore}
                </Button>
              ) : null}
              <Button
                tone={canRescore ? "mist" : "blue"}
                disabled={reachedLimit}
                onClick={handleRetry}
              >
                {copy.retry}
              </Button>
            </>
          ) : null}

          {phase === "result" ? (
            <Button
              tone={lastResult && lastResult.overall < PASS_SCORE ? "blue" : "mist"}
              disabled={reachedLimit}
              onClick={handleRetry}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {copy.retry} ({attempts}/{MAX_ATTEMPTS})
            </Button>
          ) : null}

          <Button
            tone={phase === "result" && lastResult && lastResult.overall >= PASS_SCORE ? "blue" : "outlineInk"}
            disabled={phase === "scoring"}
            onClick={goNext}
          >
            {isLastItem ? copy.finish : copy.next}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
