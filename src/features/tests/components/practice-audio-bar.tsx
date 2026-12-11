"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { testsCopy } from "@/content/tests";
import { formatDuration } from "@/features/library/filters";

const PRACTICE_SPEEDS = [0.75, 1, 1.25] as const;

type PitchPreservingAudio = HTMLAudioElement & {
  preservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

export function PracticeAudioBar({
  audioUrl,
  durationMs,
  active,
}: {
  audioUrl: string;
  durationMs: number;
  active: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [loadedDurationMs, setLoadedDurationMs] = useState(durationMs);
  const [speedIndex, setSpeedIndex] = useState(1);
  const [error, setError] = useState(false);

  const speed = PRACTICE_SPEEDS[speedIndex];
  const effectiveDurationMs = loadedDurationMs > 0 ? loadedDurationMs : durationMs;

  useEffect(() => {
    const audio = audioRef.current as PitchPreservingAudio | null;
    if (!audio) return;
    audio.playbackRate = speed;
    if ("preservesPitch" in audio) audio.preservesPitch = true;
    if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
  }, [speed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!active) {
      audio.pause();
    }
    return () => {
      audio.pause();
    };
  }, [active]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setError(false);
      void audio.play().catch(() => {
        setPlaying(false);
        setError(true);
      });
    } else {
      audio.pause();
    }
  };

  const handleSeek = (nextMs: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextMs / 1000;
    setCurrentMs(nextMs);
  };

  const cycleSpeed = () => {
    setSpeedIndex((prev) => (prev + 1) % PRACTICE_SPEEDS.length);
  };

  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-4">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setError(true);
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setLoadedDurationMs(Math.round(dur * 1000));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentMs(Math.round(e.currentTarget.currentTime * 1000));
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? testsCopy.practicePause : testsCopy.practicePlay}
          aria-pressed={playing}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-azure text-white transition-colors hover:bg-azure-deep"
        >
          {playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <input
            type="range"
            min={0}
            max={Math.max(effectiveDurationMs, 1)}
            value={Math.min(currentMs, Math.max(effectiveDurationMs, 1))}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label={testsCopy.practiceSeek}
            className="h-2 w-full min-w-0 accent-azure"
          />
          <span className="shrink-0 text-sm font-medium tabular-nums text-ink-soft">
            {formatDuration(currentMs)} / {formatDuration(effectiveDurationMs)}
          </span>
        </div>

        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={testsCopy.practiceSpeed(speed)}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-mist px-3 text-sm font-semibold text-ink transition-colors hover:bg-sun/40"
        >
          {speed}×
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-sm text-bad">
          {testsCopy.audioError}
        </p>
      ) : null}
    </div>
  );
}
