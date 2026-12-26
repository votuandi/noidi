"use client";
import { useCallback, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import type { PassNumber } from "../../listening/passes";
import type { VocabCard } from "../../vocab/cards";
import { LookupCaptions } from "../../vocab/components/word-lookup";
import type { ExtendedVocabSaveState } from "../../vocab/use-vocab-save";
import type { PlayerLesson } from "../controls";
import { LessonPlayer } from "./lesson-player";

// Kéo thanh tua phát ra hàng chục vị trí: chỉ gửi vị trí cuối sau khi dừng tay.
const SETTLE_MS = 500;
const EMPTY_VOCAB: VocabCard[] = [];
const EMPTY_SAVED: ReadonlySet<string> = new Set();

function sendActivity(seconds: number, flush: boolean) {
  const body = JSON.stringify({ seconds, source: "audio", endedAtMs: Date.now() });
  if (flush && navigator.sendBeacon?.("/api/activity", body)) return;
  void fetch("/api/activity", { method: "POST", body, keepalive: true }).catch(() => {});
}

export function LearnerPlayer({
  lesson,
  initialMs,
  version,
  pass,
  vocabCards = EMPTY_VOCAB,
  saveState,
  children,
  ...playerProps
}: {
  lesson: PlayerLesson;
  initialMs: number;
  version: number;
  pass: PassNumber | null;
  vocabCards?: VocabCard[];
  saveState?: ExtendedVocabSaveState;
  children?: ReactNode;
} & Pick<ComponentProps<typeof LessonPlayer>, "persistCaptions" | "showLoops" | "onReachedEnd" | "onCaptionsChange" | "captionScope" | "defaultCaptionMode">) {
  const lastSent = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = useCallback((value: number, flush: boolean) => {
    if (pass === null) return;
    if (lastSent.current === value) return;
    lastSent.current = value;
    const body = JSON.stringify({ slug: lesson.slug, positionMs: value, version, pass });
    // Lúc rời trang: sendBeacon gửi chuỗi (text/plain — Chrome chặn Blob JSON); hàng đợi đầy thì dùng fetch keepalive.
    if (flush && navigator.sendBeacon("/api/progress", body)) return;
    void fetch("/api/progress", { method: "POST", body, keepalive: true }).then(response => {
      if (!response.ok && lastSent.current === value) lastSent.current = null;
    }).catch(() => { if (lastSent.current === value) lastSent.current = null; });
  }, [lesson.slug, version, pass]);
  const onPosition = useCallback((ms: number, flush: boolean) => {
    const value = Math.min(lesson.durationMs, Math.max(0, ms));
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (flush) send(value, true);
    else timer.current = setTimeout(() => { timer.current = null; send(value, false); }, SETTLE_MS);
  }, [lesson.durationMs, send]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const handleSavedChange = useCallback(
    (term: string, saved: boolean) => {
      saveState?.markSaved(term, saved);
    },
    [saveState],
  );
  return (
    <LessonPlayer lesson={lesson} initialMs={initialMs} onPosition={onPosition} onActivePlaySeconds={sendActivity} {...playerProps}>
      {children ?? (
        <LookupCaptions
          slug={lesson.slug}
          version={version}
          mode="learner"
          approvedVocab={vocabCards}
          savedTerms={saveState?.saved ?? EMPTY_SAVED}
          onSavedChange={handleSavedChange}
        />
      )}
    </LessonPlayer>
  );
}
