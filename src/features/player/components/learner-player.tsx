"use client";
import { useCallback, useEffect, useRef } from "react";
import { segmentIndexAt, type PlayerLesson } from "../controls";
import { LessonPlayer } from "./lesson-player";

export function LearnerPlayer({ lesson, initialMs }: { lesson: PlayerLesson; initialMs: number }) {
  const position = useRef(lesson.segments[segmentIndexAt(lesson.segments, initialMs)]?.startMs ?? 0);
  const lastSent = useRef<number | null>(null);
  const onPosition = useCallback((ms: number) => {
    position.current = Math.min(lesson.durationMs, Math.max(0, ms));
    if (lastSent.current === position.current) return;
    const value = position.current;
    lastSent.current = value;
    void fetch("/api/progress", { method: "POST", body: JSON.stringify({ slug: lesson.slug, positionMs: value }), keepalive: true }).then(response => {
      if (!response.ok && lastSent.current === value) lastSent.current = null;
    }).catch(() => { if (lastSent.current === value) lastSent.current = null; });
  }, [lesson.slug, lesson.durationMs]);
  useEffect(() => {
    const flush = () => {
      navigator.sendBeacon("/api/progress", JSON.stringify({ slug: lesson.slug, positionMs: position.current }));
    };
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); };
  }, [lesson.slug]);
  return <LessonPlayer lesson={lesson} initialMs={initialMs} onPosition={onPosition} />;
}
