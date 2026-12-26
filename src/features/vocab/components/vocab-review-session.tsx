"use client";

import Link from "next/link";
import { ArrowLeft, Check, Play, RotateCcw, Sparkles, Square, ThumbsDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "../../../components/ui/button";
import { vocabNotebookCopy as copy } from "../../../content/vocab";
import type { LevelThreshold, ThresholdLevelKey } from "../../../lib/scoring/thresholds";
import { StateNotice } from "../../admin/components/state-notice";
import { clipRange } from "../cards";
import { requeueAgainCard, splitHighlightParts, type VocabNotebookItem } from "../notebook-filter";
import { computeSm2Review, formatNextInterval, type Sm2Rating } from "../sm2";
import { useClipPlayer } from "../use-clip-player";
import { VocabSpeakPractice } from "./vocab-speak-practice";

type Update = Pick<VocabNotebookItem, "id" | "ease" | "intervalDays" | "dueAt">;
type Props = {
  initialQueue: VocabNotebookItem[];
  totalDueCount: number;
  learnerLevel: ThresholdLevelKey;
  speechThreshold: LevelThreshold;
  onCardReviewed: (updated: Update) => void;
  onExit: () => void;
  onStartNextBatch?: () => void;
};
const choices = [
  ["again", RotateCcw, "border-bad/30 bg-bad/10 text-bad"],
  ["hard", ThumbsDown, "border-warn/30 bg-warn/10 text-warn"],
  ["good", Check, "border-azure/30 bg-azure/10 text-azure"],
  ["easy", Sparkles, "border-good/30 bg-good/10 text-good"],
] as const;

export function Sentence({ item }: { item: VocabNotebookItem }) {
  if (!item.contextText) return null;
  return (
    <p lang="en" className="text-base leading-relaxed text-ink">
      {splitHighlightParts(item.contextText, item.term).map((part, i) =>
        part.match ? <mark key={i} className="rounded-md bg-sun/60 px-1 text-ink">{part.text}</mark> : part.text)}
    </p>
  );
}

export function sentenceRange(item: VocabNotebookItem) {
  const { startMs, endMs, audioUrl, lessonDurationMs } = item;
  if (!audioUrl || startMs == null || endMs == null || endMs <= startMs) return null;
  return clipRange({ startMs, endMs }, lessonDurationMs ?? endMs);
}

export function VocabReviewSession({ initialQueue, totalDueCount, learnerLevel, speechThreshold,
  onCardReviewed, onExit, onStartNextBatch }: Props) {
  const [queue, setQueue] = useState(initialQueue);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState<Sm2Rating | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const [remembered, setRemembered] = useState(0);
  const seen = useRef(new Set<string>());
  const pending = useRef(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { play, stop, playing } = useClipPlayer(audioRef);
  const reduced = useReducedMotion();
  const current = queue[index];
  const range = current && sentenceRange(current);

  function listen() {
    if (!range) return;
    setAudioFailed(false);
    play(current.id, range, { playbackRate: speed, onError: () => setAudioFailed(true) });
  }

  async function rate(rating: Sm2Rating) {
    if (pending.current || !flipped || !current) return;
    pending.current = true;
    setSubmitting(true);
    setFailed(null);
    try {
      const response = await fetch("/api/vocab/review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: current.id, rating }),
      });
      if (!response.ok) throw Error();
      const updated: Update = await response.json();
      onCardReviewed(updated);
      if (!seen.current.has(current.id)) {
        seen.current.add(current.id);
        if (rating === "good" || rating === "easy") setRemembered(n => n + 1);
      }
      if (rating === "again") {
        setQueue(previous => requeueAgainCard(previous.map(card =>
          card.id === current.id ? { ...card, ...updated } : card), index));
      }
      stop();
      setAudioFailed(false);
      setIndex(i => i + 1);
      setFlipped(false);
    } catch {
      setFailed(rating);
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!current || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]"))) return;
    if (event.key.toLowerCase() === "r") listen();
    if (!flipped && event.key === "Enter" && !(event.target instanceof HTMLElement && event.target.closest("button,a"))) {
      event.preventDefault();
      setFlipped(true);
    }
    if (flipped && /^[1-4]$/.test(event.key)) void rate(choices[Number(event.key) - 1][0]);
  });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (!current) return (
    <section className="mx-auto max-w-2xl space-y-6 rounded-3xl bg-mist p-5 text-center text-ink sm:p-8">
      <h1 className="font-display text-2xl font-bold">{copy.finish}</h1>
      <p>{copy.summary(index, Math.round(100 * remembered / Math.max(1, initialQueue.length)))}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={onExit}>{copy.back}</Button>
        {totalDueCount > initialQueue.length && onStartNextBatch &&
          <Button tone="blue" onClick={onStartNextBatch}>{copy.next}</Button>}
      </div>
    </section>
  );

  const playback = range ? (
    <div className="space-y-3">
      <Button tone="blue" onClick={listen}>
        {playing ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-5" />}
        {playing ? copy.stop : flipped ? copy.replay : copy.play}
      </Button>
      {audioFailed && <StateNotice tone="error" action={<Button onClick={listen}>{copy.retry}</Button>}>{copy.audioError}</StateNotice>}
    </div>
  ) : <StateNotice>{copy.missing}</StateNotice>;

  return (
    <section className="mx-auto max-w-2xl space-y-6 text-ink sm:space-y-8">
      <audio ref={audioRef} src={current.audioUrl ?? undefined} preload="metadata" />
      <div className="flex items-center justify-between gap-3">
        <button disabled={submitting} className="inline-flex min-h-11 items-center gap-2 rounded-full font-semibold disabled:opacity-50" onClick={onExit}>
          <ArrowLeft aria-hidden className="size-5" />{copy.back}
        </button>
        <span aria-live="polite" className="text-sm text-ink-soft">{copy.counter(index + 1, queue.length)}</span>
      </div>
      <div
        role="progressbar"
        aria-label={copy.counter(index + 1, queue.length)}
        aria-valuemin={0}
        aria-valuemax={queue.length}
        aria-valuenow={index + 1}
        className="h-2 w-full overflow-hidden rounded-full bg-mist"
      >
        <div
          className="h-full rounded-full bg-azure transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${Math.round(((index + 1) / Math.max(1, queue.length)) * 100)}%` }}
        />
      </div>
      <AnimatePresence key={index} mode="wait">
        <motion.div key={flipped ? "back" : "front"} initial={{ opacity: 0, y: reduced ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6 rounded-3xl border border-ink/10 bg-white p-5 text-center wrap-anywhere sm:p-8">
          {!flipped ? <>
            <h1 className="font-display text-2xl font-bold">{copy.prompt}</h1>
            {current.lessonTitle && <p className="text-sm text-ink-soft">{current.lessonTitle}</p>}
            {playback}
            {range && <div className="flex justify-center gap-3">
              {[0.8, 1].map((rate, i) => <button key={rate} aria-pressed={speed === rate}
                className="min-h-11 min-w-11 rounded-full px-4 font-semibold aria-pressed:bg-mist aria-pressed:text-azure"
                onClick={() => {
                  setSpeed(rate);
                  if (audioRef.current) audioRef.current.playbackRate = rate;
                }}>{copy.speeds[i]}</button>)}
            </div>}
            <Button className="w-full" onClick={() => setFlipped(true)}>{copy.flip}</Button>
          </> : <>
            <div className="space-y-3">
              <h1 lang="en" className="font-display text-3xl font-extrabold">{current.term}</h1>
              {current.ipa && <p className="font-mono text-sm text-ink-soft">{current.ipa}</p>}
              <p className="text-lg font-semibold">{current.meaningVi}</p>
              <Sentence item={current} />
            </div>
            {playback}
            {current.lessonSlug && <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-azure underline"
              href={`/lesson/${current.lessonSlug}/learn`}>{copy.lesson}</Link>}
            {current.contextText && <div><VocabSpeakPractice sentence={current.contextText} learnerLevel={learnerLevel}
              speechThreshold={speechThreshold} referenceAudioUrl={current.audioUrl} /></div>}
            {failed && <StateNotice tone="error" action={<Button onClick={() => rate(failed)}>{copy.retry}</Button>}>{copy.reviewError}</StateNotice>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {choices.map(([rating, Icon, colors]) => (
                <button key={rating} disabled={submitting} onClick={() => rate(rating)}
                  className={`min-h-13 rounded-2xl border p-3 disabled:cursor-not-allowed disabled:opacity-50 ${colors}`}>
                  <span className="flex items-center justify-center gap-2 font-bold"><Icon aria-hidden className="size-4" />{copy.ratings[rating]}</span>
                  <span className="text-sm">{formatNextInterval(computeSm2Review(current, rating))}</span>
                </button>
              ))}
            </div>
          </>}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
