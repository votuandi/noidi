"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type PitchAwareAudio = HTMLAudioElement & {
  preservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

export function useClipPlayer(audioRef: RefObject<HTMLAudioElement | null>): {
  playing: string | null; error: boolean;
  play(key: string, range: { startMs: number; endMs: number }, options?: { playbackRate?: number; onEnded?: () => void }): void; stop(): void;
} {
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const active = useRef<string | null>(null);
  const frame = useRef<number | null>(null);
  const generation = useRef(0);
  const clipEndMs = useRef<number | null>(null);
  const onEndedRef = useRef<(() => void) | null>(null);
  const stop = useCallback(() => {
    generation.current++;
    onEndedRef.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    clipEndMs.current = null;
    audioRef.current?.pause();
    active.current = null;
    setPlaying(null);
  }, [audioRef]);
  const finish = useCallback(() => {
    const cb = onEndedRef.current;
    stop();
    cb?.();
  }, [stop]);
  const play = useCallback((key: string, range: { startMs: number; endMs: number }, options?: { playbackRate?: number; onEnded?: () => void }) => {
    const same = active.current === key;
    stop();
    if (same || document.visibilityState === "hidden") return;
    const element = audioRef.current;
    if (!element) return;
    setError(false);
    const current = generation.current;
    const fail = () => { if (generation.current === current) { stop(); setError(true); } };
    try {
      const pitchAudio = element as PitchAwareAudio;
      pitchAudio.playbackRate = options?.playbackRate ?? 1;
      if ("preservesPitch" in pitchAudio) pitchAudio.preservesPitch = true;
      if ("webkitPreservesPitch" in pitchAudio) pitchAudio.webkitPreservesPitch = true;
      element.currentTime = range.startMs / 1000;
      active.current = key;
      clipEndMs.current = range.endMs;
      onEndedRef.current = options?.onEnded ?? null;
      setPlaying(key);
      const tick = () => {
        if (generation.current !== current) return;
        if (element.currentTime * 1000 >= range.endMs) { finish(); return; }
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
      void element.play().catch(fail);
    } catch { fail(); }
  }, [audioRef, finish, stop]);
  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    const fail = () => { stop(); setError(true); };
    const handleEnded = () => {
      if (active.current !== null) finish();
    };
    const checkEnd = () => {
      if (clipEndMs.current !== null && element.currentTime * 1000 >= clipEndMs.current) finish();
    };
    const visibilityChanged = () => {
      if (document.visibilityState === "hidden") stop();
    };
    element.addEventListener("error", fail);
    element.addEventListener("ended", handleEnded);
    element.addEventListener("timeupdate", checkEnd);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      element.removeEventListener("error", fail);
      element.removeEventListener("ended", handleEnded);
      element.removeEventListener("timeupdate", checkEnd);
      document.removeEventListener("visibilitychange", visibilityChanged);
      generation.current++;
      onEndedRef.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      element.pause();
      active.current = null;
      clipEndMs.current = null;
    };
  }, [audioRef, finish, stop]);
  return { playing, error, play, stop };
}
