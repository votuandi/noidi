"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/button";
import { shadowingCopy } from "../../../content/shadowing";
import { createClientScoringAdapter } from "../../../lib/scoring/client";
import type { LevelThreshold, ThresholdLevelKey } from "../../../lib/scoring/thresholds";
import {
  ScoringError,
  type AssessmentResult,
  type MatchedDrillView,
  type MatchedErrorRuleView,
  type MatchedMinimalPairView,
  type WordScore,
} from "../../../lib/scoring/types";
import { classifyWordByThreshold, type WordVisualStatus } from "../feedback";
import { createWavRecorder, type WavRecorder } from "../recorder";

const tipCopy = shadowingCopy.repeat.errorTips;
export const DRILL_MAX_RECORDING_MS = 6_000;

export interface ErrorRuleTipsProps {
  rules: readonly MatchedErrorRuleView[];
  threshold: LevelThreshold;
  levelKey: ThresholdLevelKey;
  onRetrySentence?: () => void;
  recorderFactory?: () => WavRecorder;
  assessDrill?: (
    audio: Uint8Array,
    referenceText: string,
    level: ThresholdLevelKey,
  ) => Promise<AssessmentResult>;
  initialOpenRuleId?: string | null;
  initialDrillStates?: Record<string, DrillAttemptState>;
}

export interface AudioLike {
  src: string;
  currentTime: number;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(type: "ended" | "error", listener: () => void): void;
  removeEventListener(type: "ended" | "error", listener: () => void): void;
}

export interface SingleAudioController {
  getActiveKey(): string | null;
  playSingle(key: string, url: string, onFinish?: () => void): void;
  playSequence(key: string, urls: readonly string[], onFinish?: () => void): void;
  stop(): void;
}

export function createSingleAudioController(
  createAudio: () => AudioLike = () => new Audio(),
): SingleAudioController {
  let audio: AudioLike | null = null;
  let activeKey: string | null = null;
  let cleanupListeners: (() => void) | null = null;
  let seqToken = 0;

  function clearListeners() {
    if (cleanupListeners) {
      cleanupListeners();
      cleanupListeners = null;
    }
  }

  function stop() {
    seqToken += 1;
    clearListeners();
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    activeKey = null;
  }

  function ensureAudio(): AudioLike {
    if (!audio) {
      audio = createAudio();
    }
    return audio;
  }

  function playStep(
    token: number,
    urls: readonly string[],
    index: number,
    onFinish?: () => void,
  ) {
    if (token !== seqToken) return;
    const url = urls[index];
    if (!url) {
      activeKey = null;
      onFinish?.();
      return;
    }

    const el = ensureAudio();
    clearListeners();

    const handleEnded = () => {
      clearListeners();
      if (token !== seqToken) return;
      if (index + 1 < urls.length) {
        playStep(token, urls, index + 1, onFinish);
      } else {
        activeKey = null;
        onFinish?.();
      }
    };

    const handleError = () => {
      clearListeners();
      if (token !== seqToken) return;
      activeKey = null;
      onFinish?.();
    };

    el.addEventListener("ended", handleEnded);
    el.addEventListener("error", handleError);
    cleanupListeners = () => {
      el.removeEventListener("ended", handleEnded);
      el.removeEventListener("error", handleError);
    };

    el.src = url;
    try {
      el.currentTime = 0;
    } catch {
      /* ignore */
    }
    try {
      const maybePromise = el.play();
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === "function") {
        (maybePromise as Promise<void>).catch(() => {
          handleError();
        });
      }
    } catch {
      handleError();
    }
  }

  return {
    getActiveKey() {
      return activeKey;
    },
    playSingle(key, url, onFinish) {
      stop();
      const token = seqToken;
      activeKey = key;
      playStep(token, [url], 0, onFinish);
    },
    playSequence(key, urls, onFinish) {
      const valid = urls.filter((u) => u.length > 0);
      stop();
      if (valid.length === 0) {
        onFinish?.();
        return;
      }
      const token = seqToken;
      activeKey = key;
      playStep(token, valid, 0, onFinish);
    },
    stop,
  };
}

export function formatErrorRuleHeading(
  titleVi: string,
  word: string | null,
): { prefix: string; word: string | null } {
  const trimmed = titleVi.trim();
  const chars = Array.from(trimmed);
  let normalized = trimmed;
  if (chars.length > 0) {
    const first = chars[0]!;
    const second = chars[1];
    const secondIsUpper =
      second !== undefined &&
      second === second.toLocaleUpperCase("vi") &&
      second !== second.toLocaleLowerCase("vi");
    if (!secondIsUpper) {
      normalized = first.toLocaleLowerCase("vi") + chars.slice(1).join("");
    }
  }
  const cleanWord = word?.trim() || null;
  return {
    prefix: `${tipCopy.cardPrefix} ${normalized}`,
    word: cleanWord,
  };
}

export interface DrillAttemptState {
  status: "idle" | "recording" | "scoring" | "done" | "error";
  result?: AssessmentResult;
  error?: string;
}

function drillChipClass(status: WordVisualStatus): string {
  switch (status) {
    case "good":
      return "bg-good/10 text-good";
    case "warn":
      return "bg-warn/10 text-warn";
    case "bad":
    case "omission":
    case "insertion":
      return "bg-bad/10 text-bad";
  }
}

function HighlightTargetWord({ text, targetWord }: { text: string; targetWord?: string }) {
  if (!targetWord || !targetWord.trim()) {
    return <>{text}</>;
  }
  const escaped = targetWord.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(\\b${escaped}\\b)`, "gi");
  const parts = text.split(regex);
  if (parts.length <= 1) return <>{text}</>;

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === targetWord.trim().toLowerCase() ? (
          <strong
            key={idx}
            className="font-bold underline decoration-azure/50 decoration-2 underline-offset-2"
          >
            {part}
          </strong>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

function MinimalPairList({
  ruleId,
  pairs,
  playingKey,
  onPlaySingle,
  onPlayPair,
  onStopAudio,
}: {
  ruleId: string;
  pairs: readonly MatchedMinimalPairView[];
  playingKey: string | null;
  onPlaySingle: (key: string, url: string) => void;
  onPlayPair: (key: string, urls: readonly string[]) => void;
  onStopAudio: () => void;
}) {
  if (pairs.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
        {tipCopy.minimalPairsLabel}
      </p>
      <ul className="flex flex-col gap-2">
        {pairs.map((pair, idx) => {
          const keyA = `${ruleId}:pair:${idx}:a`;
          const keyB = `${ruleId}:pair:${idx}:b`;
          const keyBoth = `${ruleId}:pair:${idx}:both`;
          const playingA = playingKey === keyA;
          const playingB = playingKey === keyB;
          const playingBoth = playingKey === keyBoth;
          const hasBoth = Boolean(pair.audioUrlA && pair.audioUrlB);

          return (
            <li
              key={`${pair.wordA}-${pair.wordB}-${idx}`}
              className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2">
                {pair.audioUrlA ? (
                  <button
                    type="button"
                    aria-label={playingA ? tipCopy.stop : tipCopy.playWordAria(pair.wordA)}
                    onClick={() =>
                      playingA ? onStopAudio() : onPlaySingle(keyA, pair.audioUrlA!)
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${
                      playingA
                        ? "border-azure bg-azure/10 text-azure"
                        : "border-ink/15 bg-mist/40 text-ink hover:bg-mist"
                    }`}
                  >
                    <span lang="en">{pair.wordA}</span>
                    {pair.ipaA ? (
                      <span className="font-mono text-xs text-ink-soft">{pair.ipaA}</span>
                    ) : null}
                    {playingA ? (
                      <Square className="size-3.5 shrink-0 fill-current" aria-hidden />
                    ) : (
                      <Volume2 className="size-4 shrink-0 text-azure" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/10 bg-mist/30 px-3.5 text-sm font-semibold text-ink">
                    <span lang="en">{pair.wordA}</span>
                    {pair.ipaA ? (
                      <span className="font-mono text-xs text-ink-soft">{pair.ipaA}</span>
                    ) : null}
                    <span className="text-xs font-normal text-ink-soft">
                      · {tipCopy.missingAudio}
                    </span>
                  </span>
                )}

                <span className="text-xs font-semibold text-ink-soft" aria-hidden>
                  ↔
                </span>

                {pair.audioUrlB ? (
                  <button
                    type="button"
                    aria-label={playingB ? tipCopy.stop : tipCopy.playWordAria(pair.wordB)}
                    onClick={() =>
                      playingB ? onStopAudio() : onPlaySingle(keyB, pair.audioUrlB!)
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${
                      playingB
                        ? "border-azure bg-azure/10 text-azure"
                        : "border-ink/15 bg-mist/40 text-ink hover:bg-mist"
                    }`}
                  >
                    <span lang="en">{pair.wordB}</span>
                    {pair.ipaB ? (
                      <span className="font-mono text-xs text-ink-soft">{pair.ipaB}</span>
                    ) : null}
                    {playingB ? (
                      <Square className="size-3.5 shrink-0 fill-current" aria-hidden />
                    ) : (
                      <Volume2 className="size-4 shrink-0 text-azure" aria-hidden />
                    )}
                  </button>
                ) : (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/10 bg-mist/30 px-3.5 text-sm font-semibold text-ink">
                    <span lang="en">{pair.wordB}</span>
                    {pair.ipaB ? (
                      <span className="font-mono text-xs text-ink-soft">{pair.ipaB}</span>
                    ) : null}
                    <span className="text-xs font-normal text-ink-soft">
                      · {tipCopy.missingAudio}
                    </span>
                  </span>
                )}
              </div>

              {hasBoth ? (
                <button
                  type="button"
                  aria-label={
                    playingBoth
                      ? tipCopy.stop
                      : tipCopy.playPairAria(pair.wordA, pair.wordB)
                  }
                  onClick={() =>
                    playingBoth
                      ? onStopAudio()
                      : onPlayPair(keyBoth, [pair.audioUrlA!, pair.audioUrlB!])
                  }
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${
                    playingBoth
                      ? "border-azure bg-azure text-white"
                      : "border-azure/25 bg-azure/5 text-azure hover:bg-azure/10"
                  }`}
                >
                  {playingBoth ? (
                    <>
                      <Square className="size-3.5 shrink-0 fill-current" aria-hidden />
                      <span>{tipCopy.stop}</span>
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5 shrink-0 fill-current" aria-hidden />
                      <span>{tipCopy.playPair}</span>
                    </>
                  )}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DrillList({
  ruleId,
  drills,
  threshold,
  playingKey,
  drillStates,
  activeRecordingKey,
  onPlaySample,
  onStopAudio,
  onStartRecord,
  onStopRecord,
}: {
  ruleId: string;
  drills: readonly MatchedDrillView[];
  threshold: LevelThreshold;
  playingKey: string | null;
  drillStates: Record<string, DrillAttemptState>;
  activeRecordingKey: string | null;
  onPlaySample: (key: string, url: string) => void;
  onStopAudio: () => void;
  onStartRecord: (drillKey: string, drill: MatchedDrillView) => void;
  onStopRecord: (drillKey: string, drill: MatchedDrillView) => void;
}) {
  if (drills.length === 0) return null;

  const completedCount = drills.reduce((acc, drill) => {
    const key = `${ruleId}:drill:${drill.id}`;
    return drillStates[key]?.status === "done" ? acc + 1 : acc;
  }, 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
          {tipCopy.drillsLabel}
        </p>
        <span className="text-xs font-semibold tabular-nums text-ink-soft">
          {tipCopy.drillsProgress(completedCount, drills.length)}
        </span>
      </div>

      <ol className="flex flex-col gap-2.5">
        {drills.map((drill, idx) => {
          const drillKey = `${ruleId}:drill:${drill.id}`;
          const audioKey = `${drillKey}:audio`;
          const isPlaying = playingKey === audioKey;
          const state: DrillAttemptState = drillStates[drillKey] ?? { status: "idle" };
          const isRecording = state.status === "recording";
          const isScoring = state.status === "scoring";
          const otherRecording =
            activeRecordingKey !== null && activeRecordingKey !== drillKey;
          const passed =
            state.status === "done" &&
            state.result !== undefined &&
            state.result.overall >= threshold.good;

          return (
            <li
              key={drill.id}
              className="flex flex-col gap-2.5 rounded-2xl border border-ink/10 bg-white p-3.5"
            >
              <p className="text-base font-medium leading-snug text-ink" lang="en">
                <span className="mr-1.5 font-bold tabular-nums text-ink-soft">{idx + 1}.</span>
                <HighlightTargetWord text={drill.text} targetWord={drill.targetWord} />
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {drill.audioUrl ? (
                  <button
                    type="button"
                    aria-label={isPlaying ? tipCopy.stop : tipCopy.playDrillAria(idx + 1)}
                    onClick={() =>
                      isPlaying ? onStopAudio() : onPlaySample(audioKey, drill.audioUrl!)
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${
                      isPlaying
                        ? "border-azure bg-azure/10 text-azure"
                        : "border-ink/15 bg-mist/50 text-ink hover:bg-mist"
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="size-3.5 shrink-0 fill-current" aria-hidden />
                        <span>{tipCopy.stop}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="size-4 shrink-0 text-azure" aria-hidden />
                        <span>{tipCopy.playSample}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-ink-soft">
                    {tipCopy.missingAudio}
                  </span>
                )}

                {isRecording ? (
                  <button
                    type="button"
                    onClick={() => onStopRecord(drillKey, drill)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-tangerine px-4 text-sm font-semibold text-white transition hover:opacity-95"
                  >
                    <span
                      className="size-2.5 rounded-full bg-bad ring-2 ring-white/80"
                      aria-hidden
                    />
                    <span>{tipCopy.stopAndScore}</span>
                  </button>
                ) : isScoring ? (
                  <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-mist px-3.5 text-sm font-semibold text-ink-soft">
                    <Loader2
                      className="size-4 animate-spin motion-reduce:animate-none"
                      aria-hidden
                    />
                    <span>{tipCopy.scoring}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={otherRecording}
                    onClick={() => onStartRecord(drillKey, drill)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-azure/30 bg-azure/10 px-4 text-sm font-semibold text-azure transition hover:bg-azure/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Mic className="size-4 shrink-0" aria-hidden />
                    <span>{state.status === "done" ? tipCopy.retryDrill : tipCopy.record}</span>
                  </button>
                )}
              </div>

              {state.status === "done" && state.result ? (
                <div className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-mist/40 p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                        passed ? "bg-good/10 text-good" : "bg-warn/10 text-warn"
                      }`}
                    >
                      {passed ? (
                        <Check className="size-3.5 shrink-0" aria-hidden />
                      ) : (
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                      )}
                      <span>{Math.round(state.result.overall)}/100</span>
                      <span>· {passed ? tipCopy.passed : tipCopy.notPassed}</span>
                    </span>
                  </div>

                  {state.result.words.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {state.result.words.map((w: WordScore) => {
                        const status = classifyWordByThreshold(w, threshold);
                        return (
                          <span
                            key={`${w.index}-${w.word}`}
                            lang="en"
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${drillChipClass(status)}`}
                          >
                            <span>{w.word}</span>
                            {w.score !== null ? (
                              <span className="tabular-nums opacity-80">
                                {Math.round(w.score)}
                              </span>
                            ) : null}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {state.status === "error" && state.error ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bad/10 px-3 py-2 text-xs font-medium text-bad"
                >
                  <span>{state.error}</span>
                  <button
                    type="button"
                    onClick={() => onStartRecord(drillKey, drill)}
                    className="inline-flex min-h-11 items-center rounded-full bg-white px-3 text-xs font-semibold text-bad shadow-xs hover:bg-mist"
                  >
                    {tipCopy.retryDrill}
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ErrorRuleTips({
  rules,
  threshold,
  levelKey,
  onRetrySentence,
  recorderFactory,
  assessDrill,
  initialOpenRuleId = null,
  initialDrillStates,
}: ErrorRuleTipsProps): ReactNode {
  const reducedMotion = useReducedMotion();
  const [openRuleId, setOpenRuleId] = useState<string | null>(initialOpenRuleId);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [drillStates, setDrillStates] = useState<Record<string, DrillAttemptState>>(
    () => initialDrillStates ?? {},
  );
  const [activeRecordingKey, setActiveRecordingKey] = useState<string | null>(null);

  const audioControllerRef = useRef<SingleAudioController | null>(null);
  const recorderRef = useRef<WavRecorder | null>(null);
  const recordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scoringClientRef = useRef<ReturnType<typeof createClientScoringAdapter> | null>(null);
  const mountedRef = useRef(true);

  const getAudioController = useCallback(() => {
    if (!audioControllerRef.current) {
      audioControllerRef.current = createSingleAudioController();
    }
    return audioControllerRef.current;
  }, []);

  const stopAudio = useCallback(() => {
    audioControllerRef.current?.stop();
    setPlayingKey(null);
  }, []);

  const cancelActiveRecording = useCallback(() => {
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current) {
      try {
        recorderRef.current.cancel();
      } catch {
        /* ignore */
      }
      recorderRef.current = null;
    }
    setActiveRecordingKey(null);
    setDrillStates((states) => {
      let changed = false;
      const next: Record<string, DrillAttemptState> = {};
      for (const [key, value] of Object.entries(states)) {
        if (value.status === "recording") {
          next[key] = { status: "idle" };
          changed = true;
        } else {
          next[key] = value;
        }
      }
      return changed ? next : states;
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      audioControllerRef.current?.stop();
      if (recordTimerRef.current) {
        clearTimeout(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  // Đóng thẻ khi nhấn Escape
  useEffect(() => {
    if (!openRuleId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        stopAudio();
        cancelActiveRecording();
        setOpenRuleId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openRuleId, stopAudio, cancelActiveRecording]);

  const handleToggleRule = useCallback(
    (ruleId: string) => {
      stopAudio();
      cancelActiveRecording();
      setOpenRuleId((prev) => (prev === ruleId ? null : ruleId));
    },
    [stopAudio, cancelActiveRecording],
  );

  const handlePlaySingle = useCallback(
    (key: string, url: string) => {
      cancelActiveRecording();
      setPlayingKey(key);
      getAudioController().playSingle(key, url, () => {
        if (mountedRef.current) {
          setPlayingKey((cur) => (cur === key ? null : cur));
        }
      });
    },
    [cancelActiveRecording, getAudioController],
  );

  const handlePlayPair = useCallback(
    (key: string, urls: readonly string[]) => {
      cancelActiveRecording();
      setPlayingKey(key);
      getAudioController().playSequence(key, urls, () => {
        if (mountedRef.current) {
          setPlayingKey((cur) => (cur === key ? null : cur));
        }
      });
    },
    [cancelActiveRecording, getAudioController],
  );

  const handleStopRecord = useCallback(
    async (drillKey: string, drill: MatchedDrillView) => {
      if (recordTimerRef.current) {
        clearTimeout(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (!recorder) return;
      recorderRef.current = null;
      setActiveRecordingKey(null);
      setDrillStates((prev) => ({ ...prev, [drillKey]: { status: "scoring" } }));

      try {
        const recorded = await recorder.stop();
        const result = assessDrill
          ? await assessDrill(recorded.wavBytes, drill.text, levelKey)
          : await (() => {
              if (!scoringClientRef.current) {
                scoringClientRef.current = createClientScoringAdapter();
              }
              return scoringClientRef.current.assess(recorded.wavBytes, drill.text, "en-US", {
                purpose: "drill",
                level: levelKey,
              });
            })();

        if (!mountedRef.current) return;
        setDrillStates((prev) => ({
          ...prev,
          [drillKey]: { status: "done", result },
        }));
      } catch (err) {
        if (!mountedRef.current) return;
        const message =
          err instanceof ScoringError ? err.message : tipCopy.scoreError;
        setDrillStates((prev) => ({
          ...prev,
          [drillKey]: { status: "error", error: message },
        }));
      }
    },
    [assessDrill, levelKey],
  );

  const handleStartRecord = useCallback(
    async (drillKey: string, drill: MatchedDrillView) => {
      stopAudio();
      cancelActiveRecording();

      const recorder = (recorderFactory ?? createWavRecorder)();
      recorderRef.current = recorder;
      setActiveRecordingKey(drillKey);
      setDrillStates((prev) => ({ ...prev, [drillKey]: { status: "recording" } }));

      try {
        await recorder.start();
      } catch {
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setActiveRecordingKey(null);
        setDrillStates((prev) => ({
          ...prev,
          [drillKey]: { status: "error", error: tipCopy.micError },
        }));
        return;
      }

      if (!mountedRef.current || recorderRef.current !== recorder) {
        recorder.cancel();
        return;
      }

      recordTimerRef.current = setTimeout(() => {
        void handleStopRecord(drillKey, drill);
      }, DRILL_MAX_RECORDING_MS);
    },
    [stopAudio, cancelActiveRecording, recorderFactory, handleStopRecord],
  );

  const handleRetrySentence = useCallback(() => {
    stopAudio();
    cancelActiveRecording();
    setOpenRuleId(null);
    onRetrySentence?.();
  }, [stopAudio, cancelActiveRecording, onRetrySentence]);

  if (rules.length === 0) return null;

  const panelTransition = reducedMotion
    ? { duration: 0.12 }
    : { type: "spring" as const, bounce: 0, duration: 0.25 };

  return (
    <section
      aria-label={tipCopy.heading}
      className="flex flex-col gap-3 border-t border-ink/10 pt-3"
    >
      <h3 className="text-sm font-bold text-ink">{tipCopy.heading}</h3>

      <div className="flex flex-col gap-2.5">
        {rules.map((rule) => {
          const isOpen = openRuleId === rule.ruleId;
          const primaryWord = rule.evidence[0]?.word ?? null;
          const heading = formatErrorRuleHeading(rule.titleVi, primaryWord);
          const panelId = `error-rule-panel-${rule.ruleId}`;

          return (
            <div key={rule.ruleId} className="flex flex-col gap-2">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => handleToggleRule(rule.ruleId)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn/5 px-3.5 py-2.5 text-left text-sm font-semibold text-ink transition hover:bg-warn/10 active:scale-[0.99]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-warn/15 text-warn"
                    aria-hidden
                  >
                    <AlertCircle className="size-4" />
                  </span>
                  <span className="min-w-0 leading-snug">
                    {heading.prefix}
                    {heading.word ? (
                      <>
                        {" "}
                        {tipCopy.inWord}{" "}
                        <em lang="en" className="font-bold italic">
                          {heading.word}
                        </em>
                      </>
                    ) : null}
                  </span>
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-ink-soft transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    id={panelId}
                    key={panelId}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={panelTransition}
                    className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4 sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                          {tipCopy.explainLabel}
                        </p>
                        <p className="text-sm leading-relaxed text-ink">{rule.explainVi}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={tipCopy.close}
                        onClick={() => handleToggleRule(rule.ruleId)}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-ink/10 text-ink-soft transition hover:bg-mist hover:text-ink"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>

                    <div className="flex flex-col gap-1 rounded-2xl border border-azure/15 bg-mist/70 p-3.5 text-ink">
                      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">
                        {tipCopy.tipLabel}
                      </p>
                      <p className="text-sm leading-relaxed text-ink">{rule.tipVi}</p>
                    </div>

                    <MinimalPairList
                      ruleId={rule.ruleId}
                      pairs={rule.minimalPairs}
                      playingKey={playingKey}
                      onPlaySingle={handlePlaySingle}
                      onPlayPair={handlePlayPair}
                      onStopAudio={stopAudio}
                    />

                    <DrillList
                      ruleId={rule.ruleId}
                      drills={rule.drills}
                      threshold={threshold}
                      playingKey={playingKey}
                      drillStates={drillStates}
                      activeRecordingKey={activeRecordingKey}
                      onPlaySample={handlePlaySingle}
                      onStopAudio={stopAudio}
                      onStartRecord={handleStartRecord}
                      onStopRecord={handleStopRecord}
                    />

                    {onRetrySentence ? (
                      <div className="pt-1">
                        <Button
                          tone="blue"
                          onClick={handleRetrySentence}
                          className="w-full sm:w-auto"
                        >
                          <RotateCcw className="size-4 shrink-0" aria-hidden />
                          <span>{tipCopy.retrySentence}</span>
                        </Button>
                      </div>
                    ) : null}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
