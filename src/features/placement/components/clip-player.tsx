"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { placementCopy } from "@/content/placement";
import { Button } from "@/components/ui/button";

const copy = placementCopy.onboarding;

function formatSec(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ClipPlayer({
  audioUrl,
  startMs,
  endMs,
}: {
  audioUrl: string;
  startMs: number;
  endMs: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const durationMs = Math.max(0, endMs - startMs);
  const startSec = startMs / 1000;
  const endSec = endMs / 1000;

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  function handleLoadedMetadata() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.currentTime < startSec - 0.1 || audio.currentTime >= endSec) {
      audio.currentTime = startSec;
      setElapsedMs(0);
    }
  }

  function handleTimeUpdate() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.currentTime < startSec - 0.1) {
      audio.currentTime = startSec;
      setElapsedMs(0);
      return;
    }
    if (audio.currentTime >= endSec) {
      audio.pause();
      audio.currentTime = startSec;
      setPlaying(false);
      setElapsedMs(durationMs);
      return;
    }
    setElapsedMs(Math.max(0, Math.round((audio.currentTime - startSec) * 1000)));
  }

  async function handleToggle() {
    const audio = audioRef.current;
    if (!audio) return;
    setError(null);

    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }

    try {
      const shouldSeek = audio.currentTime < startSec || audio.currentTime >= endSec - 0.05;
      if (shouldSeek) {
        audio.currentTime = startSec;
        setElapsedMs(0);
      }
      await audio.play();
      if (audio.currentTime < startSec - 0.1) {
        audio.currentTime = startSec;
        setElapsedMs(0);
      }
      setPlaying(true);
      setHasPlayed(true);
    } catch {
      setPlaying(false);
      setError(copy.clipError);
    }
  }

  async function handleReplay() {
    const audio = audioRef.current;
    if (!audio) return;
    setError(null);
    try {
      audio.currentTime = startSec;
      setElapsedMs(0);
      await audio.play();
      if (audio.currentTime < startSec - 0.1) {
        audio.currentTime = startSec;
        setElapsedMs(0);
      }
      setPlaying(true);
      setHasPlayed(true);
    } catch {
      setPlaying(false);
      setError(copy.clipError);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setError(copy.clipError);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          tone="blue"
          onClick={handleToggle}
          className="min-h-13 rounded-full"
        >
          {playing ? (
            <>
              <Pause className="size-4" aria-hidden />
              {copy.pauseClip}
            </>
          ) : (
            <>
              <Play className="size-4" aria-hidden />
              {copy.playClip}
            </>
          )}
        </Button>

        {hasPlayed ? (
          <Button
            tone="outlineInk"
            onClick={handleReplay}
            className="min-h-13 rounded-full"
          >
            <RotateCcw className="size-4" aria-hidden />
            {copy.replayClip}
          </Button>
        ) : null}

        <span className="text-sm font-medium tabular-nums text-ink-soft">
          {formatSec(elapsedMs)} / {formatSec(durationMs)}
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
