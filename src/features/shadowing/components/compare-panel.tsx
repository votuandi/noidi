"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Minus,
  Play,
  Plus,
  Repeat,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { shadowingCopy } from "../../../content/shadowing";
import {
  classifyWordByThreshold,
  matchReferenceWords,
  type ReferenceWordLike,
  type WordVisualStatus,
} from "../../scoring/feedback";
import type { LevelThreshold } from "../../../lib/scoring/thresholds";
import type { AssessmentResult, SavedRecordingPair, WordScore } from "../../../lib/scoring/types";
import {
  formatDurationSec,
  resolveSentenceCompareSteps,
  resolveWordCompareSteps,
  type AudioRange,
  type CompareOrder,
  type CompareSourceKey,
  type CompareStep,
  type WordCompareNotice,
} from "../compare";
import {
  DEFAULT_WAVEFORM_BARS,
  extractWavPeaks,
  fallbackWaveformPeaks,
  loadAudioWaveformPeaks,
} from "../waveform";

export const PAUSE_BETWEEN_MS = 250;

export type ComparePlaybackState =
  | "idle"
  | "playing_ref"
  | "pause_between"
  | "playing_user"
  | "error";

export interface CompareAudioLike {
  currentTime: number;
  readonly ended: boolean;
  readonly readyState?: number;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(
    type: "ended" | "timeupdate" | "loadedmetadata" | "error",
    listener: () => void,
  ): void;
  removeEventListener(
    type: "ended" | "timeupdate" | "loadedmetadata" | "error",
    listener: () => void,
  ): void;
}

export interface ComparePlaybackSnapshot {
  state: ComparePlaybackState;
  refProgress: number;
  userProgress: number;
}

export interface ComparePlaybackControllerDeps {
  getRefAudio: () => CompareAudioLike | null;
  getUserAudio: () => CompareAudioLike | null;
  getRefUrl: () => string | null;
  getUserUrl: () => string | null;
  getRefRange: () => AudioRange;
  getUserDurationMs: () => number | null;
  isLooping: () => boolean;
  onUpdate: (snapshot: ComparePlaybackSnapshot) => void;
  pauseBetweenMs?: number;
  scheduleFrame?: (cb: () => void) => number;
  cancelFrame?: (id: number) => void;
}

export interface ComparePlaybackController {
  start(steps: readonly CompareStep[]): void;
  stop(nextState?: ComparePlaybackState): void;
  dispose(): void;
}

export function createComparePlaybackController(
  deps: ComparePlaybackControllerDeps,
): ComparePlaybackController {
  const pauseBetweenMs = deps.pauseBetweenMs ?? PAUSE_BETWEEN_MS;
  const scheduleFrame =
    deps.scheduleFrame ??
    ((cb: () => void) =>
      typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : 0);
  const cancelFrame =
    deps.cancelFrame ??
    ((id: number) => {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
    });

  let runId = 0;
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  let activeCleanup: (() => void) | null = null;
  let refProgress = 0;
  let userProgress = 0;
  let state: ComparePlaybackState = "idle";

  function emit() {
    deps.onUpdate({ state, refProgress, userProgress });
  }

  function clearTimersAndListeners() {
    if (pauseTimer !== null) {
      clearTimeout(pauseTimer);
      pauseTimer = null;
    }
    if (rafId !== null) {
      cancelFrame(rafId);
      rafId = null;
    }
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  }

  function stop(nextState: ComparePlaybackState = "idle") {
    runId += 1;
    clearTimersAndListeners();
    deps.getRefAudio()?.pause();
    deps.getUserAudio()?.pause();
    refProgress = 0;
    userProgress = 0;
    state = nextState;
    emit();
  }

  function start(steps: readonly CompareStep[]) {
    stop("idle");
    if (steps.length === 0) return;

    const myRunId = runId;

    const runStep = (index: number) => {
      if (runId !== myRunId) return;
      const step = steps[index];
      if (!step) {
        stop("idle");
        return;
      }

      const refAudio = deps.getRefAudio();
      const userAudio = deps.getUserAudio();
      refAudio?.pause();
      userAudio?.pause();
      clearTimersAndListeners();

      const targetAudio = step.track === "ref" ? refAudio : userAudio;
      const targetUrl = step.track === "ref" ? deps.getRefUrl() : deps.getUserUrl();
      if (!targetAudio || !targetUrl) {
        if (index + 1 < steps.length) {
          runStep(index + 1);
        } else {
          stop("idle");
        }
        return;
      }

      state = step.track === "ref" ? "playing_ref" : "playing_user";
      const refRange = deps.getRefRange();
      const totalRefSpan = Math.max(1, refRange.endMs - refRange.startMs);
      const totalUserSpan = Math.max(1, deps.getUserDurationMs() ?? step.range.endMs);

      const updateTrackProgress = (currentMs: number) => {
        if (step.track === "ref") {
          refProgress = Math.max(0, Math.min(1, (currentMs - refRange.startMs) / totalRefSpan));
        } else {
          userProgress = Math.max(0, Math.min(1, currentMs / totalUserSpan));
        }
        emit();
      };

      let finished = false;
      const finishStep = () => {
        if (finished || runId !== myRunId) return;
        finished = true;
        clearTimersAndListeners();
        targetAudio.pause();
        updateTrackProgress(step.range.endMs);

        const hasNext = index + 1 < steps.length;
        if (hasNext || deps.isLooping()) {
          state = "pause_between";
          emit();
          pauseTimer = setTimeout(() => {
            pauseTimer = null;
            if (runId !== myRunId) return;
            if (hasNext) {
              runStep(index + 1);
            } else {
              refProgress = 0;
              userProgress = 0;
              runStep(0);
            }
          }, pauseBetweenMs);
        } else {
          stop("idle");
        }
      };

      const onEnded = () => finishStep();
      const onTimeUpdate = () => {
        if (runId !== myRunId) return;
        const nowMs = targetAudio.currentTime * 1000;
        updateTrackProgress(nowMs);
        if (nowMs >= step.range.endMs) {
          finishStep();
        }
      };

      const tick = () => {
        if (finished || runId !== myRunId) return;
        const nowMs = targetAudio.currentTime * 1000;
        updateTrackProgress(nowMs);
        if (targetAudio.ended || nowMs >= step.range.endMs) {
          finishStep();
          return;
        }
        rafId = scheduleFrame(tick);
      };

      const seekAndPlay = () => {
        if (finished || runId !== myRunId) return;
        try {
          targetAudio.currentTime = step.range.startMs / 1000;
        } catch {
          // Bỏ qua nếu trình duyệt không cho seek trước khi phát
        }
        updateTrackProgress(step.range.startMs);

        const playPromise = targetAudio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              if (runId !== myRunId) {
                targetAudio.pause();
                return;
              }
              rafId = scheduleFrame(tick);
            })
            .catch(() => {
              if (runId === myRunId) {
                stop("error");
              }
            });
        } else {
          rafId = scheduleFrame(tick);
        }
      };

      const needsMetadata =
        typeof targetAudio.readyState === "number" &&
        targetAudio.readyState < 1 &&
        step.range.startMs > 0;

      const onLoadedMetadata = () => {
        targetAudio.removeEventListener("loadedmetadata", onLoadedMetadata);
        targetAudio.removeEventListener("error", onMetadataError);
        seekAndPlay();
      };
      const onMetadataError = () => {
        targetAudio.removeEventListener("loadedmetadata", onLoadedMetadata);
        targetAudio.removeEventListener("error", onMetadataError);
        if (runId === myRunId) {
          stop("error");
        }
      };

      targetAudio.addEventListener("ended", onEnded);
      targetAudio.addEventListener("timeupdate", onTimeUpdate);
      if (needsMetadata) {
        targetAudio.addEventListener("loadedmetadata", onLoadedMetadata);
        targetAudio.addEventListener("error", onMetadataError);
      }
      activeCleanup = () => {
        targetAudio.removeEventListener("ended", onEnded);
        targetAudio.removeEventListener("timeupdate", onTimeUpdate);
        if (needsMetadata) {
          targetAudio.removeEventListener("loadedmetadata", onLoadedMetadata);
          targetAudio.removeEventListener("error", onMetadataError);
        }
      };

      if (needsMetadata) {
        updateTrackProgress(step.range.startMs);
      } else {
        seekAndPlay();
      }
    };

    runStep(0);
  }

  return {
    start,
    stop,
    dispose() {
      stop("idle");
    },
  };
}

export interface ComparePanelProps {
  referenceAudioUrl: string | null;
  referenceRange: { startMs: number; endMs: number };
  referenceWords: readonly ReferenceWordLike[];
  latestAudioUrl: string | null;
  latestWavBytes?: Uint8Array | null;
  latestResult: AssessmentResult;
  savedRecordings?: SavedRecordingPair | null;
  threshold: LevelThreshold;
  autoPlayOnMount?: boolean;
  onClose: () => void;
}

interface WaveformTrackProps {
  label: string;
  durationMs: number | null;
  peaks: readonly number[];
  progress: number;
  variant: "ref" | "user";
  active: boolean;
  highlight?: { start: number; end: number } | null;
}

const WaveformTrack = memo(function WaveformTrack({
  label,
  durationMs,
  peaks,
  progress,
  variant,
  active,
  highlight,
}: WaveformTrackProps) {
  const barCount = peaks.length || DEFAULT_WAVEFORM_BARS;
  const viewWidth = 280;
  const viewHeight = 48;
  const step = viewWidth / barCount;
  const barWidth = Math.max(2, step * 0.62);

  const activeRing = active
    ? variant === "ref"
      ? "ring-2 ring-azure/40"
      : "ring-2 ring-tangerine/40"
    : "";

  const playedFill = variant === "ref" ? "fill-azure" : "fill-tangerine";
  const unplayedFill = variant === "ref" ? "fill-azure/30" : "fill-tangerine/35";
  const highlightFill = variant === "ref" ? "fill-azure/15" : "fill-tangerine/15";

  return (
    <div
      className={`rounded-xl bg-mist/50 p-3 transition-shadow ${activeRing}`}
      data-track={variant}
      data-active={active ? "true" : "false"}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
          <Volume2
            className={`size-3.5 ${variant === "ref" ? "text-azure" : "text-tangerine"}`}
            aria-hidden="true"
          />
          {label}
        </span>
        <span className="text-xs tabular-nums text-ink-soft">{formatDurationSec(durationMs)}</span>
      </div>
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        className="h-12 w-full"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        {highlight && highlight.end > highlight.start ? (
          <rect
            x={highlight.start * viewWidth}
            y={2}
            width={Math.max(4, (highlight.end - highlight.start) * viewWidth)}
            height={viewHeight - 4}
            rx={4}
            className={highlightFill}
          />
        ) : null}
        {peaks.map((peak, index) => {
          const h = Math.max(4, Math.round(peak * (viewHeight - 6)));
          const x = index * step + (step - barWidth) / 2;
          const y = (viewHeight - h) / 2;
          const barRatio = (index + 0.5) / barCount;
          const isPlayed = progress > 0 && barRatio <= progress;
          return (
            <rect
              key={index}
              x={x}
              y={y}
              width={barWidth}
              height={h}
              rx={1.5}
              className={isPlayed ? playedFill : unplayedFill}
            />
          );
        })}
      </svg>
    </div>
  );
});

function wordChipIcon(status: WordVisualStatus) {
  switch (status) {
    case "good":
      return <Check className="size-3.5 shrink-0" aria-hidden="true" />;
    case "warn":
      return <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />;
    case "bad":
      return <X className="size-3.5 shrink-0" aria-hidden="true" />;
    case "omission":
      return <Minus className="size-3.5 shrink-0" aria-hidden="true" />;
    case "insertion":
      return <Plus className="size-3.5 shrink-0" aria-hidden="true" />;
  }
}

function wordChipStyle(status: WordVisualStatus, selected: boolean): string {
  if (selected) {
    return "border-azure bg-azure/10 text-azure";
  }
  switch (status) {
    case "good":
      return "border-good/30 bg-good/10 text-good hover:border-good";
    case "warn":
      return "border-warn/35 bg-warn/10 text-warn hover:border-warn";
    case "bad":
      return "border-bad/35 bg-bad/10 text-bad hover:border-bad";
    case "omission":
      return "border-bad/35 border-dashed bg-bad/5 text-bad hover:border-bad";
    case "insertion":
      return "border-ink-soft/35 bg-mist text-ink-soft hover:border-ink-soft";
  }
}

function computeHighlightRatio(
  range: AudioRange | null,
  baseStartMs: number,
  totalDurationMs: number | null,
): { start: number; end: number } | null {
  if (!range || !totalDurationMs || totalDurationMs <= 0) return null;
  const start = Math.max(0, Math.min(1, (range.startMs - baseStartMs) / totalDurationMs));
  const end = Math.max(start, Math.min(1, (range.endMs - baseStartMs) / totalDurationMs));
  return end > start ? { start, end } : null;
}

export function ComparePanel({
  referenceAudioUrl,
  referenceRange,
  referenceWords,
  latestAudioUrl,
  latestWavBytes = null,
  latestResult,
  savedRecordings = null,
  threshold,
  autoPlayOnMount = false,
  onClose,
}: ComparePanelProps) {
  const copy = shadowingCopy.repeat.compare;
  const statusLabels = shadowingCopy.repeat.feedback.wordStatusLabels;
  const reducedMotion = useReducedMotion();

  const [source, setSource] = useState<CompareSourceKey>("latest");
  const [order, setOrder] = useState<CompareOrder>("ref-first");
  const [loop, setLoop] = useState(false);
  const [selectedWordIndex, setSelectedWordIndex] = useState<number | null>(null);
  const [playback, setPlayback] = useState<ComparePlaybackSnapshot>({
    state: "idle",
    refProgress: 0,
    userProgress: 0,
  });

  const fallbackPeaks = useMemo(() => fallbackWaveformPeaks(DEFAULT_WAVEFORM_BARS), []);

  const [refWaveResult, setRefWaveResult] = useState<{
    key: string;
    peaks: number[];
    durationMs: number | null;
  } | null>(null);

  const [userWaveResult, setUserWaveResult] = useState<{
    url: string;
    peaks: number[];
    durationMs: number | null;
  } | null>(null);

  const [metadataUserDuration, setMetadataUserDuration] = useState<{
    url: string;
    durationMs: number;
  } | null>(null);

  const refAudioRef = useRef<HTMLAudioElement | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);
  const loopRef = useRef(loop);
  const refUrlRef = useRef(referenceAudioUrl);
  const refRangeRef = useRef(referenceRange);

  const firstOption = useMemo(() => {
    const first = savedRecordings?.first ?? null;
    if (!first) return null;
    if (latestResult.attemptId && first.attemptId === latestResult.attemptId) return null;
    return first;
  }, [savedRecordings, latestResult.attemptId]);

  const bestOption = useMemo(() => {
    const best = savedRecordings?.best ?? null;
    if (!best) return null;
    if (latestResult.attemptId && best.attemptId === latestResult.attemptId) return null;
    if (firstOption && best.attemptId === firstOption.attemptId) return null;
    return best;
  }, [savedRecordings, latestResult.attemptId, firstOption]);

  const effectiveSource: CompareSourceKey =
    source === "first" && !firstOption
      ? "latest"
      : source === "best" && !bestOption
        ? "latest"
        : source;

  const activeUserAudioUrl = useMemo(() => {
    if (effectiveSource === "first" && firstOption) return firstOption.audioUrl;
    if (effectiveSource === "best" && bestOption) return bestOption.audioUrl;
    return latestAudioUrl;
  }, [effectiveSource, firstOption, bestOption, latestAudioUrl]);

  const activeWords: readonly WordScore[] = useMemo(() => {
    if (effectiveSource === "first" && firstOption) return firstOption.words;
    if (effectiveSource === "best" && bestOption) return bestOption.words;
    return latestResult.words;
  }, [effectiveSource, firstOption, bestOption, latestResult.words]);

  const matchedReferenceWords = useMemo(
    () => matchReferenceWords(activeWords, referenceWords),
    [activeWords, referenceWords],
  );

  const { startMs: refStartMs, endMs: refEndMs } = referenceRange;
  const refWaveKey = referenceAudioUrl
    ? `${referenceAudioUrl}:${refStartMs}:${refEndMs}`
    : null;

  // Waveform cho câu gốc
  useEffect(() => {
    if (!referenceAudioUrl || !refWaveKey) return;
    let cancelled = false;

    void loadAudioWaveformPeaks(
      referenceAudioUrl,
      { startMs: refStartMs, endMs: refEndMs },
      DEFAULT_WAVEFORM_BARS,
    ).then(
      ({ peaks, durationMs }) => {
        if (cancelled) return;
        setRefWaveResult({ key: refWaveKey, peaks, durationMs });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [referenceAudioUrl, refWaveKey, refStartMs, refEndMs]);

  const refPeaks =
    refWaveKey && refWaveResult?.key === refWaveKey ? refWaveResult.peaks : fallbackPeaks;
  const refDurationMs = useMemo(() => {
    if (refWaveKey && refWaveResult?.key === refWaveKey && refWaveResult.durationMs !== null) {
      return refWaveResult.durationMs;
    }
    const span = refEndMs - refStartMs;
    return Number.isFinite(span) && span > 0 ? Math.round(span) : null;
  }, [refWaveKey, refWaveResult, refStartMs, refEndMs]);

  const latestSyncPeaks = useMemo(() => {
    if (effectiveSource !== "latest" || !latestWavBytes) return null;
    return extractWavPeaks(latestWavBytes, DEFAULT_WAVEFORM_BARS);
  }, [effectiveSource, latestWavBytes]);

  // Waveform cho giọng người học (chỉ tải async khi không có latestWavBytes đồng bộ)
  useEffect(() => {
    if ((effectiveSource === "latest" && latestSyncPeaks) || !activeUserAudioUrl) {
      return;
    }

    let cancelled = false;
    void loadAudioWaveformPeaks(activeUserAudioUrl, undefined, DEFAULT_WAVEFORM_BARS).then(
      ({ peaks, durationMs }) => {
        if (cancelled) return;
        setUserWaveResult({ url: activeUserAudioUrl, peaks, durationMs });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [effectiveSource, latestSyncPeaks, activeUserAudioUrl]);

  const userPeaks =
    latestSyncPeaks ??
    (activeUserAudioUrl && userWaveResult?.url === activeUserAudioUrl
      ? userWaveResult.peaks
      : fallbackPeaks);

  const userDurationMs = useMemo(() => {
    if (
      activeUserAudioUrl &&
      metadataUserDuration?.url === activeUserAudioUrl &&
      metadataUserDuration.durationMs > 0
    ) {
      return metadataUserDuration.durationMs;
    }
    if (
      activeUserAudioUrl &&
      userWaveResult?.url === activeUserAudioUrl &&
      userWaveResult.durationMs !== null &&
      userWaveResult.durationMs > 0
    ) {
      return userWaveResult.durationMs;
    }
    if (effectiveSource === "latest" && latestResult.audioSeconds > 0) {
      return Math.round(latestResult.audioSeconds * 1000);
    }
    let maxEnd = 0;
    for (const w of activeWords) {
      if (w.endMs !== null && w.endMs > maxEnd) maxEnd = w.endMs;
    }
    if (maxEnd > 0) return Math.round(maxEnd);
    return effectiveSource === "latest" && latestResult.audioSeconds > 0
      ? Math.round(latestResult.audioSeconds * 1000)
      : null;
  }, [
    activeUserAudioUrl,
    metadataUserDuration,
    userWaveResult,
    effectiveSource,
    activeWords,
    latestResult,
  ]);

  const userUrlRef = useRef(activeUserAudioUrl);
  const userDurationRef = useRef(userDurationMs);

  useEffect(() => {
    loopRef.current = loop;
    refUrlRef.current = referenceAudioUrl;
    refRangeRef.current = referenceRange;
    userUrlRef.current = activeUserAudioUrl;
    userDurationRef.current = userDurationMs;
  }, [loop, referenceAudioUrl, referenceRange, activeUserAudioUrl, userDurationMs]);

  const controllerRef = useRef<ComparePlaybackController | null>(null);

  const currentSelection = useMemo<{
    steps: CompareStep[];
    notice: WordCompareNotice;
    refRange: AudioRange | null;
    userRange: AudioRange | null;
  }>(() => {
    if (selectedWordIndex !== null && activeWords[selectedWordIndex]) {
      const resolved = resolveWordCompareSteps(
        order,
        activeWords[selectedWordIndex],
        matchedReferenceWords[selectedWordIndex] ?? null,
      );
      const filteredSteps = resolved.steps.filter((step) =>
        step.track === "ref" ? Boolean(referenceAudioUrl) : Boolean(activeUserAudioUrl),
      );
      return { ...resolved, steps: filteredSteps };
    }

    const effectiveRefRange = referenceAudioUrl ? referenceRange : null;
    const effectiveUserMs = activeUserAudioUrl ? userDurationMs ?? 3000 : null;
    return {
      steps: resolveSentenceCompareSteps(order, effectiveRefRange, effectiveUserMs),
      notice: null,
      refRange: effectiveRefRange,
      userRange: effectiveUserMs ? { startMs: 0, endMs: effectiveUserMs } : null,
    };
  }, [
    selectedWordIndex,
    activeWords,
    matchedReferenceWords,
    order,
    referenceAudioUrl,
    referenceRange,
    activeUserAudioUrl,
    userDurationMs,
  ]);

  const stopPlayback = useCallback(() => {
    controllerRef.current?.stop("idle");
  }, []);

  const startSteps = useCallback((steps: readonly CompareStep[]) => {
    controllerRef.current?.start(steps);
  }, []);

  const initialAutoPlayStepsRef = useRef(currentSelection.steps);
  useEffect(() => {
    initialAutoPlayStepsRef.current = currentSelection.steps;
  }, [currentSelection.steps]);

  // Khởi tạo controller, tự phát 1 lượt nếu bật autoPlayOnMount, và dừng sạch khi ẩn tab / unmount
  useEffect(() => {
    const ctrl = createComparePlaybackController({
      getRefAudio: () => refAudioRef.current,
      getUserAudio: () => userAudioRef.current,
      getRefUrl: () => refUrlRef.current,
      getUserUrl: () => userUrlRef.current,
      getRefRange: () => refRangeRef.current,
      getUserDurationMs: () => userDurationRef.current,
      isLooping: () => loopRef.current,
      onUpdate: setPlayback,
    });
    controllerRef.current = ctrl;

    if (autoPlayOnMount && initialAutoPlayStepsRef.current.length > 0) {
      ctrl.start(initialAutoPlayStepsRef.current);
    }

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        ctrl.stop("idle");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, [autoPlayOnMount]);

  const isPlaying =
    playback.state === "playing_ref" ||
    playback.state === "pause_between" ||
    playback.state === "playing_user";

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startSteps(currentSelection.steps);
    }
  };

  const handleToggleOrder = () => {
    const nextOrder: CompareOrder = order === "ref-first" ? "user-first" : "ref-first";
    setOrder(nextOrder);
    if (isPlaying) {
      if (selectedWordIndex !== null && activeWords[selectedWordIndex]) {
        const resolved = resolveWordCompareSteps(
          nextOrder,
          activeWords[selectedWordIndex],
          matchedReferenceWords[selectedWordIndex] ?? null,
        );
        const filtered = resolved.steps.filter((s) =>
          s.track === "ref" ? Boolean(referenceAudioUrl) : Boolean(activeUserAudioUrl),
        );
        startSteps(filtered);
      } else {
        const effectiveRefRange = referenceAudioUrl ? referenceRange : null;
        const effectiveUserMs = activeUserAudioUrl ? userDurationMs ?? 3000 : null;
        startSteps(resolveSentenceCompareSteps(nextOrder, effectiveRefRange, effectiveUserMs));
      }
    }
  };

  const handleSelectSource = (nextSource: CompareSourceKey) => {
    if (nextSource === effectiveSource) return;
    stopPlayback();
    setSelectedWordIndex(null);
    setSource(nextSource);
  };

  const handleSelectSentence = () => {
    setSelectedWordIndex(null);
    const effectiveRefRange = referenceAudioUrl ? referenceRange : null;
    const effectiveUserMs = activeUserAudioUrl ? userDurationMs ?? 3000 : null;
    startSteps(resolveSentenceCompareSteps(order, effectiveRefRange, effectiveUserMs));
  };

  const handleSelectWord = (wordIndex: number) => {
    const word = activeWords[wordIndex];
    if (!word) return;
    setSelectedWordIndex(wordIndex);
    const resolved = resolveWordCompareSteps(
      order,
      word,
      matchedReferenceWords[wordIndex] ?? null,
    );
    const filtered = resolved.steps.filter((s) =>
      s.track === "ref" ? Boolean(referenceAudioUrl) : Boolean(activeUserAudioUrl),
    );
    startSteps(filtered);
  };

  const handleClose = () => {
    stopPlayback();
    onClose();
  };

  const refHighlight =
    selectedWordIndex !== null
      ? computeHighlightRatio(currentSelection.refRange, referenceRange.startMs, refDurationMs)
      : null;
  const userHighlight =
    selectedWordIndex !== null
      ? computeHighlightRatio(currentSelection.userRange, 0, userDurationMs)
      : null;

  const hasSavedOptions = Boolean(firstOption || bestOption);
  const canPlay = Boolean(referenceAudioUrl || activeUserAudioUrl);

  const motionProps = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.12 },
      }
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: 6 },
        transition: { type: "spring" as const, bounce: 0, duration: 0.28 },
      };

  return (
    <motion.section
      {...motionProps}
      aria-label={copy.title}
      className="flex flex-col gap-4 rounded-2xl border border-azure/25 bg-white p-4 shadow-sm sm:p-5"
    >
      <audio
        ref={refAudioRef}
        src={referenceAudioUrl ?? undefined}
        preload="auto"
        className="hidden"
      />
      <audio
        ref={userAudioRef}
        src={activeUserAudioUrl ?? undefined}
        preload="auto"
        className="hidden"
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (activeUserAudioUrl && Number.isFinite(dur) && dur > 0) {
            setMetadataUserDuration({ url: activeUserAudioUrl, durationMs: Math.round(dur * 1000) });
          }
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-ink">{copy.title}</h3>
        <button
          type="button"
          onClick={handleClose}
          aria-label={copy.close}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-ink/15 bg-white text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {hasSavedOptions ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink-soft">{copy.sourceLabel}:</span>
          <button
            type="button"
            aria-pressed={effectiveSource === "latest"}
            onClick={() => handleSelectSource("latest")}
            className={`min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              effectiveSource === "latest"
                ? "border-azure bg-azure/10 text-azure"
                : "border-ink/15 bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
            }`}
          >
            {copy.sources.latest} ({Math.round(latestResult.overall)})
          </button>
          {firstOption ? (
            <button
              type="button"
              aria-pressed={effectiveSource === "first"}
              onClick={() => handleSelectSource("first")}
              className={`min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                effectiveSource === "first"
                  ? "border-azure bg-azure/10 text-azure"
                  : "border-ink/15 bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
              }`}
            >
              {copy.sources.first} ({Math.round(firstOption.overall)})
            </button>
          ) : null}
          {bestOption ? (
            <button
              type="button"
              aria-pressed={effectiveSource === "best"}
              onClick={() => handleSelectSource("best")}
              className={`min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                effectiveSource === "best"
                  ? "border-azure bg-azure/10 text-azure"
                  : "border-ink/15 bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
              }`}
            >
              {copy.sources.best} ({Math.round(bestOption.overall)})
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <WaveformTrack
          label={copy.refTrack}
          durationMs={refDurationMs}
          peaks={refPeaks}
          progress={playback.refProgress}
          variant="ref"
          active={playback.state === "playing_ref"}
          highlight={refHighlight}
        />
        <WaveformTrack
          label={copy.userTrack}
          durationMs={userDurationMs}
          peaks={userPeaks}
          progress={playback.userProgress}
          variant="user"
          active={playback.state === "playing_user"}
          highlight={userHighlight}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canPlay}
          onClick={handleTogglePlay}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-azure px-4 text-sm font-semibold text-white transition-transform hover:bg-azure-deep active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPlaying ? (
            <>
              <Square className="size-4" aria-hidden="true" />
              {copy.stop}
            </>
          ) : (
            <>
              <Play className="size-4" aria-hidden="true" />
              {copy.play}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleOrder}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 text-sm font-semibold text-ink transition-colors hover:border-azure/50 hover:text-azure active:scale-[0.98]"
        >
          <ArrowLeftRight className="size-4" aria-hidden="true" />
          {order === "ref-first" ? copy.orderRefFirst : copy.orderUserFirst}
        </button>

        <button
          type="button"
          aria-pressed={loop}
          onClick={() => setLoop((prev) => !prev)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors active:scale-[0.98] ${
            loop
              ? "border-azure bg-azure/10 text-azure"
              : "border-ink/15 bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
          }`}
        >
          <Repeat className="size-4" aria-hidden="true" />
          {copy.loop}
        </button>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`text-xs font-semibold ${
          playback.state === "error" ? "text-bad" : "text-azure"
        }`}
      >
        {copy.status[playback.state]}
      </p>

      {activeWords.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-ink/10 pt-3">
          <p className="text-xs text-ink-soft">{copy.wordHint}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={selectedWordIndex === null}
              onClick={handleSelectSentence}
              className={`min-h-11 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
                selectedWordIndex === null
                  ? "border-azure bg-azure/10 text-azure"
                  : "border-ink/15 bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
              }`}
            >
              {copy.wholeSentence}
            </button>

            {activeWords.map((word, index) => {
              const status = classifyWordByThreshold(word, threshold);
              const selected = selectedWordIndex === index;
              return (
                <button
                  key={`${word.index}-${word.word}-${index}`}
                  type="button"
                  lang="en"
                  aria-pressed={selected}
                  onClick={() => handleSelectWord(index)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors ${wordChipStyle(status, selected)}`}
                >
                  {wordChipIcon(status)}
                  <span>{word.word}</span>
                  <span className="sr-only">({statusLabels[status]})</span>
                </button>
              );
            })}
          </div>

          {currentSelection.notice ? (
            <p className="text-xs text-ink-soft">{copy.notices[currentSelection.notice]}</p>
          ) : null}
        </div>
      ) : null}
    </motion.section>
  );
}
