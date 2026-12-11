"use client";
import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useReducedMotion } from "motion/react";
import { playerCopy as copy } from "@/content/player";
import { startsTurn, wordIndexAt, type CaptionMode } from "../captions";
import { alignWords, type EditIssue } from "../transcript-edit";
import type { PlayerSegment } from "../controls";
import { usePlayer } from "./player-context";

export type CaptionRangeSelection = {
  segment: number;
  fromWord: number;
  toWord: number;
  anchor: HTMLElement;
};

export type CaptionRange = {
  segment: number;
  fromWord: number;
  toWord: number;
};

type PhraseDraft = {
  segment: number;
  anchorWord: number;
  endWord: number;
};

const emptyIssues: EditIssue[] = [];
const LONG_PRESS_MS = 350;
const MOVE_CANCEL_PX = 10;
const MAX_TERM_LENGTH = 60;

const blockSpace = (event: KeyboardEvent) => {
  if (event.key === " ") event.preventDefault();
};

function clampPhraseRange(segment: PlayerSegment, anchor: number, target: number): { fromWord: number; toWord: number } {
  const step = target >= anchor ? 1 : -1;
  let end = anchor;
  for (let i = anchor + step; step > 0 ? i <= target : i >= target; i += step) {
    const from = Math.min(anchor, i);
    const to = Math.max(anchor, i);
    const joined = segment.words
      .slice(from, to + 1)
      .map((w) => w.t)
      .join(" ");
    if (joined.length > MAX_TERM_LENGTH) break;
    end = i;
  }
  return { fromWord: Math.min(anchor, end), toWord: Math.max(anchor, end) };
}

const CaptionLine = memo(function CaptionLine({
  segment,
  number,
  activeWord,
  active,
  mode,
  marks,
  showSpeaker,
  onWord,
  selectedWord,
  issues,
  playSegment,
  lookupEnabled,
  highlightFrom,
  highlightTo,
  onWordPointerDown,
  onWordPointerMove,
  onWordPointerEnd,
  onWordClick,
  onWordKeyDown,
}: {
  segment: PlayerSegment;
  number: number;
  activeWord: number;
  active: boolean;
  mode: CaptionMode;
  marks: boolean;
  showSpeaker: boolean;
  onWord?: (segment: number, word: number) => void;
  selectedWord: number;
  issues: EditIssue[];
  playSegment: (i: number) => void;
  lookupEnabled: boolean;
  highlightFrom: number;
  highlightTo: number;
  onWordPointerDown?: (segment: number, word: number, event: PointerEvent<HTMLButtonElement>) => void;
  onWordPointerMove?: (event: PointerEvent<HTMLButtonElement>) => void;
  onWordPointerEnd?: () => void;
  onWordClick?: (segment: number, word: number, el: HTMLButtonElement) => void;
  onWordKeyDown?: (segment: number, word: number, event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const spans = alignWords(segment.text, segment.words);
  const content = (
    <>
      <span lang="en" className="block text-lg leading-relaxed sm:text-xl">
        {segment.words.map((word, i) => {
          const span = spans?.[i];
          const before = span ? segment.text.slice(i ? spans![i - 1].end : 0, span.start) : i ? " " : "";
          const baseClass = `${i === activeWord ? "rounded-md bg-sun/60" : ""} ${marks && word.stress ? "font-bold" : ""} ${marks && word.weak ? "text-ink-soft" : ""} ${issues.some((issue) => issue.segmentId === segment.id && issue.wordIndex === i) ? "text-bad underline" : ""}`;
          const text = span ? segment.text.slice(span.start, span.end) : word.t;
          const inRange = i >= highlightFrom && i <= highlightTo;

          if (onWord) {
            return (
              <span key={i}>
                {before}
                <button
                  type="button"
                  data-s={word.s}
                  data-e={word.e}
                  data-active={i === activeWord || undefined}
                  onKeyDown={blockSpace}
                  className={`min-h-11 min-w-11 rounded-md px-1 ${baseClass} ${selectedWord === i ? "ring-2 ring-azure" : ""}`}
                  onClick={() => onWord(number, i)}
                >
                  {text}
                </button>
                {marks && word.linkNext ? <span aria-hidden className="text-azure">‿</span> : null}
              </span>
            );
          }

          if (lookupEnabled) {
            return (
              <span key={i}>
                {before}
                <button
                  type="button"
                  data-segment-index={number}
                  data-word-index={i}
                  aria-pressed={inRange || undefined}
                  onPointerDown={(e) => onWordPointerDown?.(number, i, e)}
                  onPointerMove={onWordPointerMove}
                  onPointerUp={onWordPointerEnd}
                  onPointerCancel={onWordPointerEnd}
                  onKeyDown={(e) => onWordKeyDown?.(number, i, e)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onWordClick?.(number, i, e.currentTarget);
                  }}
                  className={`inline-flex min-h-11 items-center rounded-md px-1 transition-transform duration-100 hover:bg-azure/10 active:scale-95 motion-reduce:transform-none ${baseClass} ${inRange ? "bg-azure/15 ring-2 ring-azure" : ""}`}
                >
                  <span data-s={word.s} data-e={word.e} data-active={i === activeWord || undefined}>
                    {text}
                  </span>
                </button>
                {marks && word.linkNext ? <span aria-hidden className="text-azure">‿</span> : null}
              </span>
            );
          }

          return (
            <span key={i}>
              {before}
              <span data-s={word.s} data-e={word.e} data-active={i === activeWord || undefined} className={baseClass}>
                {text}
              </span>
              {marks && word.linkNext ? <span aria-hidden className="text-azure">‿</span> : null}
            </span>
          );
        })}
        {spans ? segment.text.slice(spans.at(-1)?.end ?? 0) : null}
      </span>
      {mode === "bi" && segment.vi ? (
        <span lang="vi" className="block text-sm text-ink-soft">
          {segment.vi}
        </span>
      ) : null}
    </>
  );

  const className = `w-full rounded-2xl px-3 py-2 text-left text-ink ${active ? "bg-white shadow" : "hover:bg-white/70"}`;

  if (onWord) {
    return (
      <div data-caption-row={number}>
        {showSpeaker ? <p className="px-3 pt-2 text-sm font-semibold text-ink-soft">{segment.speakerLabel}</p> : null}
        <div aria-current={active || undefined} className={className}>
          {content}
        </div>
      </div>
    );
  }

  if (lookupEnabled) {
    return (
      <div data-caption-row={number}>
        {showSpeaker ? <p className="px-3 pt-2 text-sm font-semibold text-ink-soft">{segment.speakerLabel}</p> : null}
        <div
          aria-current={active || undefined}
          className={className}
          onClick={(e) => {
            if (!(e.target instanceof Element) || !e.target.closest("[data-word-index]")) {
              playSegment(number);
            }
          }}
        >
          {content}
        </div>
      </div>
    );
  }

  return (
    <div data-caption-row={number}>
      {showSpeaker ? <p className="px-3 pt-2 text-sm font-semibold text-ink-soft">{segment.speakerLabel}</p> : null}
      <button type="button" aria-current={active || undefined} className={className} onKeyDown={blockSpace} onClick={() => playSegment(number)}>
        {content}
      </button>
    </div>
  );
});

export function Captions({
  onWord,
  selected,
  issues = emptyIssues,
  onSelectRange,
  selectedRange,
}: {
  onWord?: (segment: number, word: number) => void;
  selected?: { segment: number; word: number } | null;
  issues?: EditIssue[];
  onSelectRange?: (sel: CaptionRangeSelection) => void;
  selectedRange?: CaptionRange | null;
}) {
  const player = usePlayer();
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const lookupEnabled = Boolean(onSelectRange && !onWord);

  const [phraseDraft, setPhraseDraft] = useState<PhraseDraft | null>(null);
  const pressRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    startX: number;
    startY: number;
    triggered: boolean;
  }>({ timer: null, startX: 0, startY: 0, triggered: false });

  const clearTimer = useCallback(() => {
    if (pressRef.current.timer !== null) {
      clearTimeout(pressRef.current.timer);
      pressRef.current.timer = null;
    }
  }, []);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const handleWordPointerDown = useCallback(
    (segment: number, word: number, event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return;
      clearTimer();
      pressRef.current.startX = event.clientX;
      pressRef.current.startY = event.clientY;
      pressRef.current.triggered = false;
      pressRef.current.timer = setTimeout(() => {
        pressRef.current.timer = null;
        pressRef.current.triggered = true;
        setPhraseDraft({ segment, anchorWord: word, endWord: word });
      }, LONG_PRESS_MS);
    },
    [clearTimer],
  );

  const handleWordPointerMove = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (pressRef.current.timer === null) return;
      const dist = Math.hypot(event.clientX - pressRef.current.startX, event.clientY - pressRef.current.startY);
      if (dist > MOVE_CANCEL_PX) {
        clearTimer();
      }
    },
    [clearTimer],
  );

  const handleWordPointerEnd = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const handleWordClick = useCallback(
    (segment: number, word: number, el: HTMLButtonElement) => {
      if (!onSelectRange) return;
      if (pressRef.current.triggered) {
        pressRef.current.triggered = false;
        return;
      }
      if (phraseDraft && phraseDraft.segment === segment) {
        const seg = player.segments[segment];
        if (!seg) return;
        const range = clampPhraseRange(seg, phraseDraft.anchorWord, word);
        setPhraseDraft(null);
        onSelectRange({ segment, fromWord: range.fromWord, toWord: range.toWord, anchor: el });
        return;
      }
      setPhraseDraft(null);
      onSelectRange({ segment, fromWord: word, toWord: word, anchor: el });
    },
    [onSelectRange, phraseDraft, player.segments],
  );

  const handleWordKeyDown = useCallback(
    (segment: number, word: number, event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " ") {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        const seg = player.segments[segment];
        if (!seg) return;
        event.preventDefault();
        event.stopPropagation();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        setPhraseDraft((prev) => {
          const anchor = prev && prev.segment === segment ? prev.anchorWord : word;
          const currentEnd = prev && prev.segment === segment ? prev.endWord : word;
          const nextEnd = Math.max(0, Math.min(seg.words.length - 1, currentEnd + delta));
          const clamped = clampPhraseRange(seg, anchor, nextEnd);
          return {
            segment,
            anchorWord: anchor,
            endWord: nextEnd >= anchor ? clamped.toWord : clamped.fromWord,
          };
        });
        return;
      }
      if (event.key === "Enter" && phraseDraft && phraseDraft.segment === segment && onSelectRange) {
        event.preventDefault();
        const seg = player.segments[segment];
        if (!seg) return;
        const range = clampPhraseRange(seg, phraseDraft.anchorWord, phraseDraft.endWord);
        setPhraseDraft(null);
        onSelectRange({ segment, fromWord: range.fromWord, toWord: range.toWord, anchor: event.currentTarget });
        return;
      }
      if (event.key === "Escape" && phraseDraft) {
        event.preventDefault();
        setPhraseDraft(null);
      }
    },
    [onSelectRange, phraseDraft, player.segments],
  );

  useEffect(() => {
    if (player.captionMode === "off") return;
    const node = box.current;
    const row = node?.querySelector<HTMLElement>(`[data-caption-row="${player.index}"]`);
    if (!node || !row) return;
    const bounds = node.getBoundingClientRect();
    const rect = row.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
      node.scrollTo({ top: row.offsetTop - node.clientHeight / 3, behavior: reduced ? "auto" : "smooth" });
    }
  }, [player.index, player.captionMode, reduced]);

  if (player.captionMode === "off") return <p className="text-sm text-ink-soft">{copy.captionsOff}</p>;

  return (
    <div className="flex flex-col gap-1.5">
      {lookupEnabled ? (
        <p aria-live="polite" className="text-xs text-ink-soft">
          {phraseDraft ? copy.lookup.pickingPhrase : copy.lookup.hint}
        </p>
      ) : null}
      <div ref={box} className="relative max-h-64 overflow-y-auto rounded-2xl bg-white/60 p-2 sm:max-h-80">
        {player.segments.map((segment, i) => {
          let highlightFrom = -1;
          let highlightTo = -1;
          if (phraseDraft && phraseDraft.segment === i) {
            highlightFrom = Math.min(phraseDraft.anchorWord, phraseDraft.endWord);
            highlightTo = Math.max(phraseDraft.anchorWord, phraseDraft.endWord);
          } else if (selectedRange && selectedRange.segment === i) {
            highlightFrom = selectedRange.fromWord;
            highlightTo = selectedRange.toWord;
          }

          return (
            <CaptionLine
              key={segment.id}
              segment={segment}
              number={i}
              active={player.index === i}
              activeWord={player.index === i ? wordIndexAt(segment.words, player.currentMs) : -1}
              mode={player.captionMode}
              marks={player.marks}
              showSpeaker={startsTurn(player.segments, i)}
              onWord={onWord}
              selectedWord={selected?.segment === i ? selected.word : -1}
              issues={issues}
              playSegment={player.playSegment}
              lookupEnabled={lookupEnabled}
              highlightFrom={highlightFrom}
              highlightTo={highlightTo}
              onWordPointerDown={lookupEnabled ? handleWordPointerDown : undefined}
              onWordPointerMove={lookupEnabled ? handleWordPointerMove : undefined}
              onWordPointerEnd={lookupEnabled ? handleWordPointerEnd : undefined}
              onWordClick={lookupEnabled ? handleWordClick : undefined}
              onWordKeyDown={lookupEnabled ? handleWordKeyDown : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
