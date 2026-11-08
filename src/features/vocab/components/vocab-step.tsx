"use client";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vocabCopy as copy } from "@/content/vocab";
import type { PlayerSegment } from "@/features/player/controls";
import { createActiveTimer } from "@/lib/analytics/active-timer";
import { track } from "@/lib/analytics/track";
import { clipRange, type VocabCard as Card } from "../cards";
import { readKnown, writeKnown } from "../known-storage";
import { useClipPlayer } from "../use-clip-player";
import { VocabCard } from "./vocab-card";

export type VocabStepData = { slug: string; version: number | null; audioUrl: string; durationMs: number; cards: Card[]; segments: PlayerSegment[]; savedTerms: string[] };
const setTerm = (terms: ReadonlySet<string>, term: string, enabled: boolean) => {
  const next = new Set(terms);
  if (enabled) next.add(term); else next.delete(term);
  return next;
};
export function VocabStep({ data, mode, onDone, onSavedChange }: { data: VocabStepData; mode: "learner" | "preview"; onDone(reason: "skip" | "start"): void; onSavedChange?(term: string, enabled: boolean): void }) {
  const headingId = useId();
  const audio = useRef<HTMLAudioElement>(null);
  const { playing, error, play, stop } = useClipPlayer(audio);
  const [index, setIndex] = useState(0), [direction, setDirection] = useState(1);
  const [known, setKnown] = useState<Set<string>>(() => new Set());
  const [saved, setSaved] = useState(() => new Set(data.savedTerms));
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const pending = useRef(new Set<string>());
  const [saveErrors, setSaveErrors] = useState<Set<string>>(() => new Set());
  const timer = useRef<ReturnType<typeof createActiveTimer> | null>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    timer.current = createActiveTimer();
    return () => { timer.current?.stop(); };
  }, []);
  useEffect(() => {
    // Đọc sau hydrate theo cooking để HTML server và lần render đầu khớp nhau.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mode === "learner") setKnown(readKnown(data.slug));
  }, [data.slug, mode]);
  const card = data.cards[index];
  const segment = card ? data.segments.find(s => s.id === card.segmentId) : undefined;
  function move(next: number) {
    if (next < 0 || next >= data.cards.length || next === index) return;
    stop(); setDirection(next > index ? 1 : -1); setIndex(next);
  }
  function done(reason: "skip" | "start") {
    stop();
    const activeMs = timer.current?.stop() ?? 0;
    if (reason === "start" && mode === "learner" && data.version !== null) track("step_completed", { lesson_slug: data.slug, lesson_version: data.version, step: "vocab", active_ms: activeMs });
    onDone(reason);
  }
  function toggleKnown() {
    const next = setTerm(known, card.term, !known.has(card.term));
    setKnown(next);
    if (mode === "learner") writeKnown(data.slug, next);
  }
  async function toggleSaved() {
    const term = card.term;
    if (pending.current.has(term)) return;
    const enabled = !saved.has(term);
    setSaved(current => setTerm(current, term, enabled));
    onSavedChange?.(term, enabled);
    setSaveErrors(current => setTerm(current, term, false));
    if (mode === "preview") return;
    pending.current.add(term);
    setSaving(current => setTerm(current, term, true));
    try {
      const response = await fetch("/api/vocab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: data.slug, version: data.version, term, saved: enabled }) });
      if (!response.ok) throw new Error("save failed");
      if (enabled && data.version !== null) track("vocab_saved", { lesson_slug: data.slug, lesson_version: data.version, source: "pre_listen" });
    } catch {
      setSaved(current => setTerm(current, term, !enabled));
      onSavedChange?.(term, !enabled);
      setSaveErrors(current => setTerm(current, term, true));
    } finally {
      pending.current.delete(term);
      setSaving(current => setTerm(current, term, false));
    }
  }
  if (!card) return null;
  return <section aria-labelledby={headingId} className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8" onKeyDown={event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); move(index + (event.key === "ArrowLeft" ? -1 : 1)); }
  }}>
    <audio ref={audio} src={data.audioUrl} preload="metadata" className="hidden" />
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div className="flex flex-col gap-3"><h2 id={headingId} tabIndex={-1} className="font-display text-2xl font-bold text-ink">{copy.title}</h2><p className="text-sm text-ink-soft">{copy.intro(data.cards.length)}</p></div>
      <Button tone="outlineInk" className="w-full md:w-auto" onClick={() => done("skip")}>{copy.skip}</Button>
    </div>
    {mode === "preview" ? <p className="inline-flex w-fit items-center gap-2 rounded-full bg-sun/40 px-3 py-1 text-sm font-semibold text-ink"><Eye className="size-4 shrink-0" aria-hidden />{copy.previewNote}</p> : null}
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.div key={index} custom={direction} variants={{ enter: (d: number) => ({ opacity: 0, x: reduced ? 0 : d * 16 }), center: { opacity: 1, x: 0 }, exit: (d: number) => ({ opacity: 0, x: reduced ? 0 : -d * 16 }) }} initial="enter" animate="center" exit="exit" transition={{ duration: reduced ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}>
        <VocabCard card={card} segment={segment} index={index} total={data.cards.length} known={known.has(card.term)} saved={saved.has(card.term)} saving={saving.has(card.term)} saveError={saveErrors.has(card.term)} playing={playing} audioError={error}
          onPlayWord={() => { if (card.startMs !== null && card.endMs !== null) play(`word:${card.term}`, clipRange({ startMs: card.startMs, endMs: card.endMs }, data.durationMs)); }}
          onPlaySentence={() => { if (segment) play(`sentence:${card.segmentId}`, { startMs: segment.startMs, endMs: segment.endMs }); }}
          onToggleKnown={toggleKnown} onToggleSaved={() => { void toggleSaved(); }} />
      </motion.div>
    </AnimatePresence>
    <nav aria-label={copy.nav} className="flex items-center justify-between gap-3">
      <Button tone="mist" className="px-3 sm:px-7" onClick={() => move(index - 1)} disabled={index === 0}><ChevronLeft className="size-5" aria-hidden />{copy.prev}</Button>
      {index === data.cards.length - 1 ? <Button tone="orange" className="px-3 sm:px-7" onClick={() => done("start")}>{copy.start}</Button> : <Button tone="blue" onClick={() => move(index + 1)}>{copy.next}<ChevronRight className="size-5" aria-hidden /></Button>}
    </nav>
  </section>;
}
