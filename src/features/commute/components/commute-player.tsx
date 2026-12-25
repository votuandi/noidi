"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { commuteCopy } from "../../../content/commute";
import {
  COMMUTE_GAPS,
  COMMUTE_SPEEDS,
  createGapScheduler,
  decideSentenceStep,
  findSegmentIndexAt,
  type CommuteGapMs,
  type CommuteSpeed,
  type GapScheduler,
} from "../engine";
import {
  clearMediaSession,
  syncMediaSessionMetadataAndHandlers,
  syncMediaSessionPosition,
} from "../media-session";
import type { CommuteDailyGoal, CommuteTrack } from "../playlist";

export const COMMUTE_PREFS_KEY = "noidi:commute:v1";
const FLUSH_INTERVAL_SECONDS = 30;
const SEEK_STEP_SECONDS = 10;

export type CommutePrefs = {
  repeatTwice: boolean;
  gapMs: CommuteGapMs;
  speed: CommuteSpeed;
};

export const DEFAULT_COMMUTE_PREFS: CommutePrefs = {
  repeatTwice: false,
  gapMs: 0,
  speed: 1,
};

export function parseCommutePrefs(raw: string | null): CommutePrefs {
  if (!raw) return DEFAULT_COMMUTE_PREFS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_COMMUTE_PREFS;
    const obj = parsed as Record<string, unknown>;
    const repeatTwice = typeof obj.repeatTwice === "boolean" ? obj.repeatTwice : false;
    const gapMs = COMMUTE_GAPS.includes(obj.gapMs as CommuteGapMs)
      ? (obj.gapMs as CommuteGapMs)
      : 0;
    const speed = COMMUTE_SPEEDS.includes(obj.speed as CommuteSpeed)
      ? (obj.speed as CommuteSpeed)
      : 1;
    return { repeatTwice, gapMs, speed };
  } catch {
    return DEFAULT_COMMUTE_PREFS;
  }
}

const prefsListeners = new Set<() => void>();

function subscribeCommutePrefs(listener: () => void): () => void {
  prefsListeners.add(listener);
  if (typeof window === "undefined") return () => prefsListeners.delete(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === COMMUTE_PREFS_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    prefsListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readRawCommutePrefs(): string | null {
  try {
    return window.localStorage.getItem(COMMUTE_PREFS_KEY);
  } catch {
    return null;
  }
}

export function saveCommutePrefs(prefs: CommutePrefs): void {
  try {
    window.localStorage.setItem(COMMUTE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage (private mode).
  }
  for (const listener of prefsListeners) listener();
}

export function formatCommuteTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

type CommutePlayerProps = {
  tracks: CommuteTrack[];
  initialDailyGoal: CommuteDailyGoal;
};

export function CommutePlayer({ tracks, initialDailyGoal }: CommutePlayerProps) {
  const reducedMotion = useReducedMotion();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [inGap, setInGap] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [positionSyncNonce, setPositionSyncNonce] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [dailyGoal, setDailyGoal] = useState<CommuteDailyGoal>(initialDailyGoal);
  const rawPrefs = useSyncExternalStore(
    subscribeCommutePrefs,
    readRawCommutePrefs,
    () => null,
  );
  const prefs = useMemo(() => parseCommutePrefs(rawPrefs), [rawPrefs]);

  const activeTrack: CommuteTrack | null = tracks[trackIndex] ?? null;

  // Refs phục vụ trình xử lý âm thanh, lặp câu, khoảng lặng và flush thời lượng
  const prefsRef = useRef<CommutePrefs>(prefs);
  const trackIndexRef = useRef(trackIndex);
  const isPlayingRef = useRef(isPlaying);
  const inGapRef = useRef(inGap);
  const activeSegIndexRef = useRef(0);
  const repeatCountRef = useRef(0);
  const positionMsRef = useRef(0);
  const gapSchedulerRef = useRef<GapScheduler | null>(null);
  const pendingMetaCleanupRef = useRef<(() => void) | null>(null);
  const pendingSecondsRef = useRef(0);
  const lastAudioUrlRef = useRef<string | null>(null);
  const flushingRef = useRef(false);

  const getGapScheduler = useCallback(() => {
    if (!gapSchedulerRef.current) {
      gapSchedulerRef.current = createGapScheduler();
    }
    return gapSchedulerRef.current;
  }, []);

  const clearPendingMeta = useCallback(() => {
    if (pendingMetaCleanupRef.current) {
      pendingMetaCleanupRef.current();
      pendingMetaCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    trackIndexRef.current = trackIndex;
  }, [trackIndex]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    inGapRef.current = inGap;
  }, [inGap]);

  const updatePrefs = useCallback((updater: (prev: CommutePrefs) => CommutePrefs) => {
    const next = updater(prefsRef.current);
    prefsRef.current = next;
    saveCommutePrefs(next);
  }, []);

  const clearGapTimer = useCallback(() => {
    gapSchedulerRef.current?.cancel();
    inGapRef.current = false;
    setInGap(false);
  }, []);

  const flushListeningSeconds = useCallback((useKeepalive = false) => {
    const seconds = Math.min(120, Math.floor(pendingSecondsRef.current));
    if (seconds < 1) return;
    if (flushingRef.current && !useKeepalive) return;

    pendingSecondsRef.current = Math.max(0, pendingSecondsRef.current - seconds);
    flushingRef.current = true;

    void fetch("/api/commute/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seconds }),
      keepalive: useKeepalive,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const payload = (await res.json()) as Partial<CommuteDailyGoal>;
        if (
          typeof payload.minutes === "number" &&
          typeof payload.commuteMinutes === "number" &&
          typeof payload.commuteSeconds === "number" &&
          typeof payload.dailyGoalMinutes === "number"
        ) {
          setDailyGoal({
            minutes: payload.minutes,
            commuteMinutes: payload.commuteMinutes,
            commuteSeconds: payload.commuteSeconds,
            dailyGoalMinutes: payload.dailyGoalMinutes,
          });
        }
      })
      .catch(() => {
        // Giữ nguyên tiến độ hiện tại nếu mất mạng tạm thời.
      })
      .finally(() => {
        flushingRef.current = false;
      });
  }, []);

  const loadAndPlayTrack = useCallback(
    (nextIndex: number, autoPlay: boolean) => {
      const target = tracks[nextIndex];
      const audio = audioRef.current;
      if (!target || !audio) return;

      clearGapTimer();
      clearPendingMeta();
      setAudioError(null);
      setTrackIndex(nextIndex);
      trackIndexRef.current = nextIndex;
      activeSegIndexRef.current = 0;
      repeatCountRef.current = 0;
      positionMsRef.current = 0;
      setPositionMs(0);
      setPositionSyncNonce((n) => n + 1);

      const needChangeSrc = lastAudioUrlRef.current !== target.audioUrl;
      if (needChangeSrc) {
        lastAudioUrlRef.current = target.audioUrl;
        audio.src = target.audioUrl;
        audio.load();
      }

      const startSeconds = target.startMs / 1000;
      const seekAndStart = () => {
        try {
          audio.currentTime = startSeconds;
        } catch {
          // Một số trình duyệt cần đợi loadedmetadata mới cho đặt currentTime.
        }
        audio.playbackRate = prefsRef.current.speed;
        if (autoPlay) {
          void audio.play().catch(() => {
            setIsPlaying(false);
          });
        } else {
          audio.pause();
          setIsPlaying(false);
        }
      };

      if (audio.readyState < 1) {
        const onMeta = () => {
          pendingMetaCleanupRef.current = null;
          audio.removeEventListener("loadedmetadata", onMeta);
          seekAndStart();
        };
        pendingMetaCleanupRef.current = () => {
          audio.removeEventListener("loadedmetadata", onMeta);
        };
        audio.addEventListener("loadedmetadata", onMeta);
      } else {
        seekAndStart();
      }
    },
    [clearGapTimer, clearPendingMeta, tracks],
  );

  // Nạp src ban đầu cho bài đầu tiên mà không tự phát
  useEffect(() => {
    const audio = audioRef.current;
    const first = tracks[0];
    if (!audio || !first || lastAudioUrlRef.current !== null) return;
    lastAudioUrlRef.current = first.audioUrl;
    audio.src = first.audioUrl;
    audio.playbackRate = prefsRef.current.speed;
  }, [tracks]);

  // Cập nhật tốc độ phát mỗi khi user đổi speed
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = prefs.speed;
  }, [prefs.speed]);

  const handlePlay = useCallback(() => {
    const audio = audioRef.current;
    const track = tracks[trackIndexRef.current];
    if (!audio || !track) return;

    setAudioError(null);
    // Bài đang chờ metadata: nạp lại với autoPlay để listener cũ không pause mất lệnh Phát
    if (lastAudioUrlRef.current !== track.audioUrl || pendingMetaCleanupRef.current) {
      loadAndPlayTrack(trackIndexRef.current, true);
      return;
    }

    if (inGapRef.current) {
      clearGapTimer();
    }

    if (audio.ended) {
      activeSegIndexRef.current = 0;
      repeatCountRef.current = 0;
    }

    if (
      track.kind === "clip" &&
      (audio.currentTime * 1000 < track.startMs || audio.currentTime * 1000 >= track.endMs - 80)
    ) {
      audio.currentTime = track.startMs / 1000;
      activeSegIndexRef.current = 0;
      repeatCountRef.current = 0;
    }

    audio.playbackRate = prefsRef.current.speed;
    void audio.play().catch(() => {
      setIsPlaying(false);
    });
  }, [clearGapTimer, loadAndPlayTrack, tracks]);

  const handlePause = useCallback(() => {
    const audio = audioRef.current;
    clearGapTimer();
    clearPendingMeta();
    if (audio && !audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
    flushListeningSeconds(false);
  }, [clearGapTimer, clearPendingMeta, flushListeningSeconds]);

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current || inGapRef.current) {
      handlePause();
    } else {
      handlePlay();
    }
  }, [handlePause, handlePlay]);

  const handlePrevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    const prevIdx = trackIndexRef.current > 0 ? trackIndexRef.current - 1 : tracks.length - 1;
    loadAndPlayTrack(prevIdx, isPlayingRef.current || inGapRef.current);
  }, [loadAndPlayTrack, tracks.length]);

  const handleNextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    const nextIdx = trackIndexRef.current + 1 < tracks.length ? trackIndexRef.current + 1 : 0;
    loadAndPlayTrack(nextIdx, isPlayingRef.current || inGapRef.current);
  }, [loadAndPlayTrack, tracks.length]);

  // Tua trong khoảng lặng hủy timer phát tiếp, nên phải tự phát lại từ vị trí mới
  const resumeAfterGapSeek = useCallback((audio: HTMLAudioElement) => {
    audio.playbackRate = prefsRef.current.speed;
    void audio.play().catch(() => setIsPlaying(false));
  }, []);

  const seekRelative = useCallback(
    (deltaSeconds: number) => {
      const audio = audioRef.current;
      const track = tracks[trackIndexRef.current];
      if (!audio || !track) return;

      const resumeAfterSeek = inGapRef.current && isPlayingRef.current;
      clearGapTimer();
      const targetMs = Math.min(
        Math.max(track.startMs, audio.currentTime * 1000 + deltaSeconds * 1000),
        Math.max(track.startMs, track.endMs - 100),
      );
      audio.currentTime = targetMs / 1000;
      const relMs = Math.max(0, targetMs - track.startMs);
      positionMsRef.current = relMs;
      setPositionMs(relMs);
      setPositionSyncNonce((n) => n + 1);

      const segIdx = findSegmentIndexAt(track.segments, targetMs);
      if (segIdx >= 0) {
        activeSegIndexRef.current = segIdx;
        repeatCountRef.current = 0;
      }
      if (resumeAfterSeek) resumeAfterGapSeek(audio);
    },
    [clearGapTimer, resumeAfterGapSeek, tracks],
  );

  const handleSliderChange = useCallback(
    (relativeMs: number) => {
      const audio = audioRef.current;
      const track = tracks[trackIndexRef.current];
      if (!audio || !track) return;

      const resumeAfterSeek = inGapRef.current && isPlayingRef.current;
      clearGapTimer();
      const clampedRel = Math.min(Math.max(0, relativeMs), track.durationMs);
      const absoluteMs = track.startMs + clampedRel;
      audio.currentTime = absoluteMs / 1000;
      positionMsRef.current = clampedRel;
      setPositionMs(clampedRel);
      setPositionSyncNonce((n) => n + 1);

      const segIdx = findSegmentIndexAt(track.segments, absoluteMs);
      if (segIdx >= 0) {
        activeSegIndexRef.current = segIdx;
        repeatCountRef.current = 0;
      }
      if (resumeAfterSeek) resumeAfterGapSeek(audio);
    },
    [clearGapTimer, resumeAfterGapSeek, tracks],
  );

  // Tiến bài tiếp khi kết thúc bài hiện tại
  const advanceAfterTrackEnd = useCallback(() => {
    clearGapTimer();
    clearPendingMeta();
    const nextIdx = trackIndexRef.current + 1;
    if (nextIdx < tracks.length) {
      loadAndPlayTrack(nextIdx, true);
    } else {
      audioRef.current?.pause();
      setIsPlaying(false);
      flushListeningSeconds(false);
    }
  }, [clearGapTimer, clearPendingMeta, flushListeningSeconds, loadAndPlayTrack, tracks.length]);

  // Xử lý timeupdate: lặp mỗi câu 2 lần + khoảng lặng giữa câu
  const handleTimeUpdate = useCallback(() => {
    const audio = audioRef.current;
    const track = tracks[trackIndexRef.current];
    if (!audio || !track || inGapRef.current) return;

    const currentMs = audio.currentTime * 1000;
    const relMs = Math.min(Math.max(0, currentMs - track.startMs), track.durationMs);
    positionMsRef.current = relMs;
    setPositionMs(relMs);

    if (audio.paused) return;

    const decision = decideSentenceStep({
      segments: track.segments,
      activeSegmentIndex: activeSegIndexRef.current,
      repeatCountForSegment: repeatCountRef.current,
      currentTimeMs: currentMs,
      repeatTwice: prefsRef.current.repeatTwice,
      gapMs: prefsRef.current.gapMs,
      isClip: track.kind === "clip",
    });

    if (decision.action === "continue") {
      const detected = findSegmentIndexAt(track.segments, currentMs);
      if (detected >= 0 && detected !== activeSegIndexRef.current) {
        activeSegIndexRef.current = detected;
        repeatCountRef.current = 0;
      }
      return;
    }

    if (decision.action === "repeat") {
      repeatCountRef.current = decision.nextRepeatCount;
      activeSegIndexRef.current = decision.segmentIndex;

      if (decision.gapMs > 0) {
        audio.pause();
        inGapRef.current = true;
        setInGap(true);
        getGapScheduler().schedule(decision.gapMs, () => {
          inGapRef.current = false;
          setInGap(false);
          if (!isPlayingRef.current) return;
          audio.currentTime = decision.seekToMs / 1000;
          audio.playbackRate = prefsRef.current.speed;
          void audio.play().catch(() => setIsPlaying(false));
        });
      } else {
        audio.currentTime = decision.seekToMs / 1000;
      }
      return;
    }

    if (decision.action === "pause-gap") {
      audio.pause();
      inGapRef.current = true;
      setInGap(true);
      activeSegIndexRef.current = decision.nextSegmentIndex;
      repeatCountRef.current = 0;
      getGapScheduler().schedule(decision.gapMs, () => {
        inGapRef.current = false;
        setInGap(false);
        if (!isPlayingRef.current) return;
        audio.currentTime = decision.seekToMs / 1000;
        audio.playbackRate = prefsRef.current.speed;
        void audio.play().catch(() => setIsPlaying(false));
      });
      return;
    }

    if (decision.action === "advance-track") {
      if (decision.gapMs > 0) {
        audio.pause();
        inGapRef.current = true;
        setInGap(true);
        getGapScheduler().schedule(decision.gapMs, () => {
          inGapRef.current = false;
          setInGap(false);
          if (!isPlayingRef.current) return;
          advanceAfterTrackEnd();
        });
      } else {
        advanceAfterTrackEnd();
      }
    }
  }, [advanceAfterTrackEnd, getGapScheduler, tracks]);

  // Lặp câu và hết khoảng lặng đều tua audio: báo lại vị trí cho màn hình khóa
  const handleSeeked = useCallback(() => {
    const audio = audioRef.current;
    const track = tracks[trackIndexRef.current];
    if (!audio || !track) return;
    positionMsRef.current = Math.min(
      Math.max(0, audio.currentTime * 1000 - track.startMs),
      track.durationMs,
    );
    setPositionSyncNonce((n) => n + 1);
  }, [tracks]);

  // Đếm giây nghe thực tế và flush mỗi 30 giây
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      pendingSecondsRef.current += 1;
      if (pendingSecondsRef.current >= FLUSH_INTERVAL_SECONDS) {
        flushListeningSeconds(false);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, flushListeningSeconds]);

  // Flush khi ẩn tab hoặc rời trang + dọn timer & Media Session khi unmount
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushListeningSeconds(true);
      }
    };
    const onPageHide = () => {
      flushListeningSeconds(true);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      clearGapTimer();
      clearPendingMeta();
      flushListeningSeconds(true);
      clearMediaSession();
    };
  }, [clearGapTimer, clearPendingMeta, flushListeningSeconds]);

  // Đồng bộ metadata & handlers của Media Session khi đổi bài hoặc handlers
  useEffect(() => {
    if (!activeTrack) {
      clearMediaSession();
      return;
    }

    syncMediaSessionMetadataAndHandlers({
      title: activeTrack.title,
      artist: "NóiĐi",
      album: commuteCopy.categories[activeTrack.category],
      handlers: {
        onPlay: handlePlay,
        onPause: handlePause,
        onPreviousTrack: handlePrevTrack,
        onNextTrack: handleNextTrack,
        onSeekBackward: (offset) => seekRelative(-offset),
        onSeekForward: (offset) => seekRelative(offset),
        onSeekTo: (seekTimeSeconds) => handleSliderChange(seekTimeSeconds * 1000),
      },
    });
  }, [
    activeTrack,
    handlePlay,
    handlePause,
    handlePrevTrack,
    handleNextTrack,
    seekRelative,
    handleSliderChange,
  ]);

  // Đồng bộ playbackState & positionState khi play/pause, tua, đổi tốc độ hoặc đổi bài
  useEffect(() => {
    if (!activeTrack) return;

    syncMediaSessionPosition({
      playbackState: isPlaying ? "playing" : "paused",
      durationSeconds: activeTrack.durationMs / 1000,
      positionSeconds: positionMsRef.current / 1000,
      playbackRate: prefs.speed,
    });
  }, [activeTrack, isPlaying, prefs.speed, positionSyncNonce]);

  const currentSegment = useMemo(() => {
    if (!activeTrack || activeTrack.segments.length === 0) return null;
    const absoluteMs = activeTrack.startMs + positionMs;
    const idx = findSegmentIndexAt(activeTrack.segments, absoluteMs);
    if (idx < 0) return activeTrack.segments[0] ?? null;
    return activeTrack.segments[idx] ?? null;
  }, [activeTrack, positionMs]);

  const goalPercent = useMemo(() => {
    if (dailyGoal.dailyGoalMinutes <= 0) return 0;
    return Math.min(100, Math.round((dailyGoal.minutes / dailyGoal.dailyGoalMinutes) * 100));
  }, [dailyGoal.dailyGoalMinutes, dailyGoal.minutes]);

  const transitionClass = reducedMotion ? "" : "transition-colors";

  return (
    <div className="mt-6 space-y-6">
      {/* Giữ đúng 1 thẻ <audio> ổn định không unmount khi chuyển bài */}
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          if (!inGapRef.current) {
            setIsPlaying(false);
          }
        }}
        onTimeUpdate={handleTimeUpdate}
        onSeeked={handleSeeked}
        onEnded={advanceAfterTrackEnd}
        onError={() => {
          setIsPlaying(false);
          clearGapTimer();
          setAudioError(commuteCopy.player.audioError);
        }}
      />

      {/* Thẻ Mục tiêu hôm nay */}
      <section aria-labelledby="commute-goal-heading" className="rounded-3xl bg-mist p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="commute-goal-heading" className="text-sm font-semibold text-ink-soft">
            {commuteCopy.goal.title}
          </h2>
          <p className="font-display text-2xl font-bold text-ink">
            {dailyGoal.minutes} / {dailyGoal.dailyGoalMinutes} {commuteCopy.goal.unit}
          </p>
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          {commuteCopy.goal.commuteSub(dailyGoal.commuteMinutes)}
        </p>
        <div
          role="progressbar"
          aria-valuenow={dailyGoal.minutes}
          aria-valuemin={0}
          aria-valuemax={dailyGoal.dailyGoalMinutes}
          aria-label={commuteCopy.goal.progressLabel(
            dailyGoal.minutes,
            dailyGoal.dailyGoalMinutes,
          )}
          className="mt-3 h-3 w-full overflow-hidden rounded-full bg-white"
        >
          <div
            className={`h-full rounded-full bg-azure ${reducedMotion ? "" : "transition-all"}`}
            style={{ width: `${goalPercent}%` }}
          />
        </div>
      </section>

      {/* Thẻ Trình phát di chuyển */}
      {activeTrack ? (
        <section
          aria-label={commuteCopy.title}
          className="rounded-3xl border border-ink/10 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-azure/10 px-3 py-1 text-xs font-semibold text-azure">
              <Headphones className="size-3.5" aria-hidden />
              {commuteCopy.categories[activeTrack.category]}
            </span>
            {typeof activeTrack.score === "number" ? (
              <span className="inline-flex items-center rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink-soft">
                {commuteCopy.player.scoreBadge(activeTrack.score)}
              </span>
            ) : null}
          </div>

          <h2 className="mt-3 font-display text-2xl font-bold text-ink">{activeTrack.title}</h2>
          <p
            lang={activeTrack.kind === "clip" ? "en" : undefined}
            className="mt-1 text-sm text-ink-soft"
          >
            {activeTrack.subtitle}
          </p>

          {/* Câu hiện tại & trạng thái khoảng lặng */}
          <div className="mt-4 min-h-14 rounded-2xl bg-mist/60 p-4">
            {currentSegment ? (
              <p lang="en" className="text-base leading-relaxed text-ink">
                {currentSegment.text}
              </p>
            ) : null}
            <p
              aria-live="polite"
              className={`mt-1 text-sm font-medium text-azure ${inGap ? "opacity-100" : "sr-only"}`}
            >
              {inGap ? commuteCopy.player.gapNotice : ""}
            </p>
          </div>

          {audioError ? (
            <p role="alert" className="mt-3 text-sm font-medium text-bad">
              {audioError}
            </p>
          ) : null}

          {/* Thanh thời gian & slider */}
          <div className="mt-4">
            <input
              type="range"
              min={0}
              max={Math.max(1000, activeTrack.durationMs)}
              step={250}
              value={Math.min(positionMs, Math.max(1000, activeTrack.durationMs))}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              aria-label={commuteCopy.player.seekSlider}
              className="h-2 w-full cursor-pointer accent-azure"
            />
            <div className="mt-1 flex items-center justify-between text-xs font-medium text-ink-soft tabular-nums">
              <span>{formatCommuteTime(positionMs)}</span>
              <span>{formatCommuteTime(activeTrack.durationMs)}</span>
            </div>
          </div>

          {/* Hàng điều khiển lớn dễ bấm 1 tay */}
          <div className="mt-5 flex items-center justify-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={handlePrevTrack}
              aria-label={commuteCopy.player.prevTrack}
              className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-full text-ink hover:bg-mist ${transitionClass}`}
            >
              <SkipBack className="size-5" aria-hidden />
            </button>

            <button
              type="button"
              onClick={() => seekRelative(-SEEK_STEP_SECONDS)}
              aria-label={commuteCopy.player.seekBack}
              className={`inline-flex min-h-12 min-w-12 flex-col items-center justify-center rounded-full text-ink hover:bg-mist ${transitionClass}`}
            >
              <RotateCcw className="size-5" aria-hidden />
              <span className="text-xs font-bold leading-none">10s</span>
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? commuteCopy.player.pause : commuteCopy.player.play}
              className={`inline-flex min-h-14 min-w-14 items-center justify-center rounded-full bg-azure text-white shadow-sm hover:bg-azure-deep ${transitionClass}`}
            >
              {isPlaying ? (
                <Pause className="size-6" aria-hidden />
              ) : (
                <Play className="size-6 translate-x-0.5" aria-hidden />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekRelative(SEEK_STEP_SECONDS)}
              aria-label={commuteCopy.player.seekForward}
              className={`inline-flex min-h-12 min-w-12 flex-col items-center justify-center rounded-full text-ink hover:bg-mist ${transitionClass}`}
            >
              <RotateCw className="size-5" aria-hidden />
              <span className="text-xs font-bold leading-none">10s</span>
            </button>

            <button
              type="button"
              onClick={handleNextTrack}
              aria-label={commuteCopy.player.nextTrack}
              className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-full text-ink hover:bg-mist ${transitionClass}`}
            >
              <SkipForward className="size-5" aria-hidden />
            </button>
          </div>

          {/* Khối Tùy chọn nhẩm theo */}
          <div className="mt-6 space-y-4 rounded-2xl bg-mist/60 p-4">
            <h3 className="text-sm font-semibold text-ink">{commuteCopy.options.heading}</h3>

            {/* Công tắc Lặp mỗi câu 2 lần */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <p id="commute-repeat-label" className="text-sm font-medium text-ink">
                  {commuteCopy.options.repeatTwiceLabel}
                </p>
                <p className="text-xs text-ink-soft">{commuteCopy.options.repeatTwiceHint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.repeatTwice}
                aria-labelledby="commute-repeat-label"
                onClick={() =>
                  updatePrefs((prev) => ({ ...prev, repeatTwice: !prev.repeatTwice }))
                }
                className={`inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full px-1 ${
                  prefs.repeatTwice ? "bg-azure justify-end" : "bg-ink/20 justify-start"
                } ${transitionClass}`}
              >
                <span className="block size-7 rounded-full bg-white shadow-sm" />
              </button>
            </div>

            {/* Khoảng lặng giữa câu */}
            <div>
              <p className="text-xs font-semibold text-ink-soft">{commuteCopy.options.gapLabel}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={commuteCopy.options.gapLabel}>
                {COMMUTE_GAPS.map((gap) => {
                  const active = prefs.gapMs === gap;
                  return (
                    <button
                      key={gap}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updatePrefs((prev) => ({ ...prev, gapMs: gap }))}
                      className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
                        active
                          ? "bg-azure text-white"
                          : "border border-ink/15 bg-white text-ink hover:bg-mist"
                      } ${transitionClass}`}
                    >
                      {commuteCopy.options.gapOptions[gap]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tốc độ */}
            <div>
              <p className="text-xs font-semibold text-ink-soft">{commuteCopy.options.speedLabel}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={commuteCopy.options.speedLabel}>
                {COMMUTE_SPEEDS.map((speed) => {
                  const active = prefs.speed === speed;
                  return (
                    <button
                      key={speed}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updatePrefs((prev) => ({ ...prev, speed }))}
                      className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
                        active
                          ? "bg-azure text-white"
                          : "border border-ink/15 bg-white text-ink hover:bg-mist"
                      } ${transitionClass}`}
                    >
                      {commuteCopy.options.speedOptions[speed]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Danh sách phát */}
      <section aria-labelledby="commute-playlist-heading" className="rounded-3xl bg-mist p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="commute-playlist-heading" className="font-display text-lg font-bold text-ink">
            {commuteCopy.playlist.heading}
          </h2>
          <span className="text-xs font-semibold text-ink-soft">
            {commuteCopy.playlist.count(tracks.length)}
          </span>
        </div>

        <ul className="mt-3 space-y-2">
          {tracks.map((track, idx) => {
            const isCurrent = idx === trackIndex;
            return (
              <li key={track.id}>
                <button
                  type="button"
                  onClick={() => loadAndPlayTrack(idx, true)}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left ${
                    isCurrent
                      ? "border-azure bg-white shadow-sm"
                      : "border-transparent bg-white/70 hover:bg-white"
                  } ${transitionClass}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-azure">
                        {commuteCopy.categories[track.category]}
                      </span>
                      {typeof track.score === "number" ? (
                        <span className="text-xs font-medium text-ink-soft">
                          · {commuteCopy.player.scoreBadge(track.score)}
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate font-semibold text-ink">{track.title}</p>
                    <p
                      lang={track.kind === "clip" ? "en" : undefined}
                      className="truncate text-xs text-ink-soft"
                    >
                      {track.subtitle}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 text-xs font-semibold text-ink-soft tabular-nums">
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 text-azure">
                        <Volume2 className="size-4" aria-hidden />
                        <span className="sr-only">{commuteCopy.playlist.nowPlaying}</span>
                      </span>
                    ) : null}
                    <span>{formatCommuteTime(track.durationMs)}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
