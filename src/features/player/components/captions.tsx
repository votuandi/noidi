"use client";
import { memo, useEffect, useRef, type KeyboardEvent } from "react";
import { useReducedMotion } from "motion/react";
import { playerCopy as copy } from "@/content/player";
import { startsTurn, wordIndexAt, type CaptionMode } from "../captions";
import { alignWords, type EditIssue } from "../transcript-edit";
import type { PlayerSegment } from "../controls";
import { usePlayer } from "./player-context";
const emptyIssues: EditIssue[] = [];
const blockSpace = (event: KeyboardEvent) => { if (event.key === " ") event.preventDefault(); };
const CaptionLine = memo(function CaptionLine({ segment, number, activeWord, active, mode, marks, showSpeaker, onWord, selectedWord, issues, playSegment }: {
  segment: PlayerSegment; number: number; activeWord: number; active: boolean; mode: CaptionMode; marks: boolean; showSpeaker: boolean;
  onWord?: (segment: number, word: number) => void; selectedWord: number; issues: EditIssue[]; playSegment: (i: number) => void;
}) {
  const spans = alignWords(segment.text, segment.words);
  const content = <><span lang="en" className="block text-lg leading-relaxed sm:text-xl">{segment.words.map((word, i) => {
    const span = spans?.[i];
    const before = span ? segment.text.slice(i ? spans![i - 1].end : 0, span.start) : i ? " " : "";
    const className = `${i === activeWord ? "rounded-md bg-sun/60" : ""} ${marks && word.stress ? "font-bold" : ""} ${marks && word.weak ? "text-ink-soft" : ""} ${issues.some(issue => issue.segmentId === segment.id && issue.wordIndex === i) ? "text-bad underline" : ""}`;
    const text = span ? segment.text.slice(span.start, span.end) : word.t;
    return <span key={i}>{before}{onWord ? <button type="button" data-s={word.s} data-e={word.e} data-active={i === activeWord || undefined} onKeyDown={blockSpace} className={`min-h-11 min-w-11 rounded-md px-1 ${className} ${selectedWord === i ? "ring-2 ring-azure" : ""}`} onClick={() => onWord(number, i)}>{text}</button> : <span data-s={word.s} data-e={word.e} data-active={i === activeWord || undefined} className={className}>{text}</span>}{marks && word.linkNext ? <span aria-hidden className="text-azure">‿</span> : null}</span>;
  })}{spans ? segment.text.slice(spans.at(-1)?.end ?? 0) : null}</span>{mode === "bi" && segment.vi ? <span lang="vi" className="block text-sm text-ink-soft">{segment.vi}</span> : null}</>;
  const className = `w-full rounded-2xl px-3 py-2 text-left text-ink ${active ? "bg-white shadow" : "hover:bg-white/70"}`;
  return <div data-caption-row={number}>{showSpeaker ? <p className="px-3 pt-2 text-sm font-semibold text-ink-soft">{segment.speakerLabel}</p> : null}{onWord ? <div aria-current={active || undefined} className={className}>{content}</div> : <button type="button" aria-current={active || undefined} className={className} onKeyDown={blockSpace} onClick={() => playSegment(number)}>{content}</button>}</div>;
});
export function Captions({ onWord, selected, issues = emptyIssues }: { onWord?: (segment: number, word: number) => void; selected?: { segment: number; word: number } | null; issues?: EditIssue[] }) {
  const player = usePlayer(); const box = useRef<HTMLDivElement>(null); const reduced = useReducedMotion();
  useEffect(() => {
    if (player.captionMode === "off") return;
    const node = box.current; const row = node?.querySelector<HTMLElement>(`[data-caption-row="${player.index}"]`);
    if (!node || !row) return;
    const bounds = node.getBoundingClientRect(), rect = row.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) node.scrollTo({ top: row.offsetTop - node.clientHeight / 3, behavior: reduced ? "auto" : "smooth" });
  }, [player.index, player.captionMode, reduced]);
  if (player.captionMode === "off") return <p className="text-sm text-ink-soft">{copy.captionsOff}</p>;
  return <div ref={box} className="relative max-h-64 overflow-y-auto rounded-2xl bg-white/60 p-2 sm:max-h-80">{player.segments.map((segment, i) => <CaptionLine key={segment.id} segment={segment} number={i} active={player.index === i} activeWord={player.index === i ? wordIndexAt(segment.words, player.currentMs) : -1} mode={player.captionMode} marks={player.marks} showSpeaker={startsTurn(player.segments, i)} onWord={onWord} selectedWord={selected?.segment === i ? selected.word : -1} issues={issues} playSegment={player.playSegment} />)}</div>;
}
