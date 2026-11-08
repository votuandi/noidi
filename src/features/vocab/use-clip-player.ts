"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export function useClipPlayer(audioRef: RefObject<HTMLAudioElement | null>): {
  playing: string | null; error: boolean;
  play(key: string, range: { startMs: number; endMs: number }): void; stop(): void;
} {
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const active = useRef<string | null>(null);
  const frame = useRef<number | null>(null);
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current++;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    audioRef.current?.pause();
    active.current = null;
    setPlaying(null);
  }, [audioRef]);
  const play = useCallback((key: string, range: { startMs: number; endMs: number }) => {
    const same = active.current === key;
    stop();
    if (same) return;
    const element = audioRef.current;
    if (!element) return;
    setError(false);
    const current = generation.current;
    const fail = () => { if (generation.current === current) { stop(); setError(true); } };
    try {
      element.currentTime = range.startMs / 1000;
      active.current = key;
      setPlaying(key);
      const tick = () => {
        if (generation.current !== current) return;
        if (element.currentTime * 1000 >= range.endMs) { stop(); return; }
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
      void element.play().catch(fail);
    } catch { fail(); }
  }, [audioRef, stop]);
  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    const fail = () => { stop(); setError(true); };
    element.addEventListener("error", fail);
    element.addEventListener("ended", stop);
    return () => {
      element.removeEventListener("error", fail);
      element.removeEventListener("ended", stop);
      generation.current++;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      element.pause();
      active.current = null;
    };
  }, [audioRef, stop]);
  return { playing, error, play, stop };
}
