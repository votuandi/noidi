"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { listeningCopy as copy } from "@/content/listening";
import { playerCopy } from "@/content/player";
import { segmentIndexAt, type PlayerLesson } from "@/features/player/controls";
import { LessonPlayer } from "@/features/player/components/lesson-player";
import { LearnerPlayer } from "@/features/player/components/learner-player";
import type { VocabCard } from "@/features/vocab/cards";
import { LookupCaptions } from "@/features/vocab/components/word-lookup";
import type { ExtendedVocabSaveState } from "@/features/vocab/use-vocab-save";
import { passConfig, type MainIdeaQuestion, type PassNumber, type SelfRating as Rating } from "../passes";
import { MainIdeaCard } from "./main-idea-card";
import { SelfRating } from "./self-rating";

const EMPTY_VOCAB: VocabCard[] = [];
const EMPTY_SAVED: ReadonlySet<string> = new Set();
const NOOP_SAVED = () => {};

export function ListenPassView({ pass, mode, lesson, version, initialMs, current, firstRating, mainIdea, previewAnswer, player, vocabCards = EMPTY_VOCAB, saveState, onComplete, onSkip, onBack }: {
  pass: PassNumber; mode: "learner" | "preview"; lesson: PlayerLesson; version: number | null; initialMs: number; current: boolean; firstRating: number | null; mainIdea: MainIdeaQuestion | null; previewAnswer: number | null; player?: ReactNode;
  vocabCards?: VocabCard[]; saveState?: ExtendedVocabSaveState;
  onComplete: (data: { pass: PassNumber; captionsUsed: boolean; answer: number | null; rating: Rating | null }) => Promise<void>;
  onSkip: () => Promise<void>; onBack: () => void;
}) {
  const config = passConfig(pass); const hint = useId();
  const [reachedEnd, setReachedEnd] = useState(false), [done, setDone] = useState(false);
  const [captionsUsed, setCaptionsUsed] = useState(false);
  const [answer, setAnswer] = useState<number | null>(null), [rating, setRating] = useState<Rating | null>(null);
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState(false);
  const pending = useRef(false);
  const storageKey = `noidi.listen.captions.${lesson.slug}.${pass}`;
  useEffect(() => {
    if (mode !== "learner" || pass === 2 || !current) return;
    try { const used = sessionStorage.getItem(storageKey) === "1"; queueMicrotask(() => setCaptionsUsed(used)); } catch { /* Storage may be unavailable. */ }
  }, [mode, pass, storageKey, current]);
  function captionsChanged(captionMode: string) {
    if (pass === 2 || captionMode === "off" || !current) return;
    setCaptionsUsed(true);
    if (mode === "learner") try { if (storageKey && current) sessionStorage.setItem(storageKey, "1"); } catch { /* Storage may be unavailable. */ }
  }
  async function check(selected: number) {
    if (mode === "preview") return selected === previewAnswer;
    const response = await fetch("/api/listen-pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check-main-idea", slug: lesson.slug, version, answer: selected }) });
    if (!response.ok) throw new Error("check failed");
    const result: unknown = await response.json();
    if (!result || typeof result !== "object" || !("correct" in result) || typeof result.correct !== "boolean") throw new Error("invalid check result");
    return result.correct;
  }
  async function save(action: "complete" | "skip") {
    if (pending.current) return;
    pending.current = true; setSaving(true); setSaveError(false);
    try { if (action === "skip") await onSkip(); else await onComplete({ pass, captionsUsed, answer, rating }); }
    catch { setSaveError(true); }
    finally { pending.current = false; setSaving(false); }
  }
  const playerProps = { lesson, initialMs, ...config, onReachedEnd: () => setReachedEnd(true), onCaptionsChange: captionsChanged };
  const revisit = mode === "learner" && !current;
  const canContinue = pass === 2 || (rating !== null && (pass !== 1 || !mainIdea || answer !== null));
  return <section className="flex flex-col gap-6">
    <div className="flex flex-col gap-3"><p className="text-sm font-semibold text-azure">{copy.counter(pass)}</p><h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink">{copy.passes[pass].title}</h2><p className="text-base text-ink-soft">{copy.passes[pass].guide}</p></div>
    {initialMs > 0 && current ? <p role="status" className="text-sm text-ink-soft">{playerCopy.resumed(segmentIndexAt(lesson.segments, initialMs) + 1)}</p> : null}
    {player ? <div onEndedCapture={() => setReachedEnd(true)} onInputCapture={event => { const input = event.target; if (input instanceof HTMLInputElement && input.type === "range" && Number(input.max) === lesson.durationMs && Number(input.value) >= lesson.durationMs - 500) setReachedEnd(true); }}>{player}</div> : mode === "learner" && version !== null ? <LearnerPlayer {...playerProps} version={version} pass={current ? pass : null} vocabCards={vocabCards} saveState={saveState} /> : <LessonPlayer {...playerProps}><LookupCaptions slug={lesson.slug} version={null} mode="preview" approvedVocab={vocabCards} savedTerms={EMPTY_SAVED} onSavedChange={NOOP_SAVED} /></LessonPlayer>}
    {captionsUsed && pass !== 2 ? <p className="text-sm text-ink-soft">{copy.captionsNote}</p> : null}
    {revisit ? <><p className="text-sm text-ink-soft">{copy.revisit}</p><Button tone="mist" className="w-full sm:w-auto sm:self-start" onClick={onBack}>{copy.back}</Button></> : <>
      {!done ? <div className="flex flex-col gap-2"><Button tone="blue" className="w-full sm:w-auto sm:self-start" aria-describedby={hint} disabled={!reachedEnd} onClick={() => setDone(true)}>{copy.done(pass)}</Button><p id={hint} className="text-sm text-ink-soft">{copy.doneHint}</p></div> : <>
        {config.asksMainIdea && mainIdea ? <MainIdeaCard question={mainIdea} check={check} onChecked={setAnswer} /> : null}
        {config.asksRating && (pass !== 1 || !mainIdea || answer !== null) ? <SelfRating pass={pass === 1 ? 1 : 3} value={rating} previous={firstRating} onChange={setRating} /> : null}
        <Button tone="blue" className="w-full sm:w-auto sm:self-start" disabled={!canContinue || saving} onClick={() => { void save("complete"); }}>{saving ? copy.next.saving : pass === 3 ? copy.next.test : copy.next[(pass + 1) as 2 | 3]}</Button>
      </>}
      {mode === "learner" && pass > 1 ? <Button tone="outlineInk" className="w-full sm:w-auto sm:self-start" disabled={saving} onClick={() => { void save("skip"); }}>{copy.skip}</Button> : null}
      {saveError ? <p role="alert" className="text-bad">{copy.next.saveError}</p> : null}
    </>}
  </section>;
}
