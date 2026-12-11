"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, Play, Trash2 } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { saveAnnotations } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { LessonPlayer } from "@/features/player/components/lesson-player";
import { Captions } from "@/features/player/components/captions";
import { usePlayer } from "@/features/player/components/player-context";
import type { PlayerLesson } from "@/features/player/controls";
import { normalizeTermKey } from "@/features/vocab/lookup";
import type { AnnotationView, AnnotationWord } from "../annotation-state";
import type { LessonLookupCount, LessonLookupVocab } from "../lookup-data";
import type { ActionState } from "../pipeline/types";
import { StateNotice } from "./state-notice";

const copy = adminCopy.captionsTab;
const input = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";
const title = "font-display text-2xl font-bold text-ink";
const needsReview = (word: AnnotationWord) => word.ipaSource === "llm" || word.ipaSource === "missing";
function ForceBilingual() {
  const { setCaptionMode } = usePlayer();
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    // Chạy sau lượt khôi phục tùy chọn đã lưu của LessonPlayer.
    queueMicrotask(() => queueMicrotask(() => setCaptionMode("bi")));
  }, [setCaptionMode]);
  return null;
}
function Sentence({ text, words }: { text: string; words: AnnotationWord[] }) {
  let offset = 0;
  const parts: ReactNode[] = [];
  for (const [i, word] of words.entries()) {
    const start = text.indexOf(word.t, offset);
    const before = start < 0 ? (i ? " " : "") : text.slice(offset, start);
    if (start >= 0) offset = start + word.t.length;
    parts.push(<span key={i}>{before}<span className={`${word.ipa.includes("ˈ") ? "font-bold" : ""} ${word.weak ? "text-ink-soft" : ""}`}>{word.t}</span>{word.linkNext ? <span aria-hidden className="text-azure">‿</span> : null}</span>);
  }
  return <p lang="en" className="text-lg leading-relaxed">{parts}{text.slice(offset)}</p>;
}
function IpaInput({ word, id, index }: { word: AnnotationWord; id: string; index: number }) {
  return <label className="block text-sm font-semibold"><span className="sr-only">{copy.ipaOf(word.t, id)}</span><input name={`ipa:${id}:${index}`} defaultValue={word.ipa} maxLength={80} className={`${input} font-mono`} /></label>;
}

export function LookupStatsSection({
  vocabTerms,
  lookupCounts,
  showVocabTable = false,
}: {
  vocabTerms: Pick<LessonLookupVocab, "term" | "ipa" | "vi">[];
  lookupCounts: LessonLookupCount[];
  showVocabTable?: boolean;
}) {
  const lookupMap = new Map(lookupCounts.map((item) => [item.termKey, item.lookupCount]));
  const vocabKeys = new Set(vocabTerms.map((item) => normalizeTermKey(item.term)));
  const outsideVocabCounts = lookupCounts.filter((item) => !vocabKeys.has(item.termKey));

  return (
    <div className="flex flex-col gap-8">
      {showVocabTable && vocabTerms.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className={title}>{copy.vocab}</h2>
          <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 text-ink-soft">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">{copy.term}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{copy.vocabIpa}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{copy.meaning}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{copy.lookupCountLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {vocabTerms.map((item, idx) => (
                  <tr key={`${item.term}-${idx}`}>
                    <td lang="en" className="px-4 py-3 font-medium text-ink">{item.term}</td>
                    <td className="px-4 py-3 font-mono text-ink-soft">{item.ipa}</td>
                    <td className="px-4 py-3 text-ink">{item.vi}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-soft tabular-nums">
                      {lookupMap.get(normalizeTermKey(item.term)) ?? 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="flex flex-col gap-4">
        <h2 className={title}>{copy.outsideVocabTitle}</h2>
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          {outsideVocabCounts.length === 0 ? (
            <p className="p-4 text-sm text-ink-soft sm:p-5">{copy.outsideVocabEmpty}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 text-ink-soft">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">{copy.term}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{copy.lookupCountLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {outsideVocabCounts.map((item) => (
                  <tr key={item.termKey}>
                    <td lang="en" className="px-4 py-3 font-medium text-ink">{item.displayTerm}</td>
                    <td className="px-4 py-3 text-right font-semibold text-ink-soft tabular-nums">{item.lookupCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

export function AnnotationEditor({ slug, view, audioUrl, editable, player, lookupCounts = [] }: {
  slug: string; view: AnnotationView; audioUrl: string; editable: boolean; player: PlayerLesson; lookupCounts?: LessonLookupCount[];
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveAnnotations, { status: "idle" });
  const [vocab, setVocab] = useState(() => view.vocab.map((v, i) => ({ ...v, key: `saved-${i}` })));
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const lookupMap = new Map(lookupCounts.map((item) => [item.termKey, item.lookupCount]));
  const preview = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef(0);
  const playingKey = useRef<string | null>(null);
  const reviews = view.segments.flatMap((s) => s.words.flatMap((w, i) => needsReview(w) ? [{ word: w, id: s.id, index: i }] : []));
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (open) preview.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }, [open, reduced]);
  const savedVocab = (item: { term: string; ipa: string; vi: string; segmentId: string }) => view.vocab.find((v) => v.term === item.term && v.ipa === item.ipa && v.vi === item.vi && v.segmentId === item.segmentId);
  const play = (key: string) => {
    cancelAnimationFrame(frame.current);
    const node = audio.current;
    if (!node) return;
    node.pause();
    if (playingKey.current === key) { playingKey.current = null; return; }
    const item = vocab.find((v) => v.key === key);
    const saved = item ? savedVocab(item) : undefined;
    if (!saved || saved.startMs === null || saved.endMs === null) return;
    playingKey.current = key;
    node.currentTime = saved.startMs / 1000;
    const end = saved.endMs;
    void node.play().then(() => {
      const tick = () => {
        if (playingKey.current !== key) return;
        if (node.currentTime * 1000 >= end || node.ended) { node.pause(); playingKey.current = null; }
        else frame.current = requestAnimationFrame(tick);
      };
      if (playingKey.current === key) frame.current = requestAnimationFrame(tick);
    }).catch(() => { playingKey.current = null; });
  };
  return <div className="flex flex-col gap-8">
    <p className="text-sm text-ink-soft">{copy.dialect}</p>
    <form action={action} className="flex flex-col gap-8">
      <input type="hidden" name="slug" value={slug} />
      <fieldset disabled={!editable || pending} className="flex min-w-0 flex-col gap-8">
        <section><h2 className={title}>{copy.review} ({reviews.length})</h2><div className="mt-4 flex flex-col gap-3">
          {!reviews.length ? <p className="text-sm text-ink-soft">{copy.reviewEmpty}</p> : reviews.map(({ word, id, index }) => <div key={`${id}-${index}`} className="rounded-xl bg-mist p-3">
            <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{word.t} · {id}</span><span className={`rounded-full px-2 text-xs font-semibold ${word.ipaSource === "llm" ? "bg-sun/60" : "bg-bad text-white"}`}>{word.ipaSource === "llm" ? copy.guess : copy.noIpa}</span></p>
            <IpaInput word={word} id={id} index={index} />
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name={`confirm:${id}:${index}`} value="1" className="size-5 accent-azure" />{copy.confirmed}<span className="sr-only">: {word.t} ({id})</span></label>
          </div>)}
        </div></section>
        <section><h2 className={title}>{copy.sentences}</h2><ol className="mt-4 flex flex-col gap-4">{view.segments.map((segment, j) => <li key={segment.id} className={`rounded-2xl border bg-white p-4 sm:p-5 ${!segment.vi.trim() ? "border-bad" : "border-ink/10"}`}>
          <input type="hidden" name="segmentIds" value={segment.id} /><input type="hidden" name={`wordCount:${segment.id}`} value={segment.words.length} />
          <p className="text-sm font-semibold text-ink-soft">{player.segments[j]?.speakerLabel} · {segment.id}</p>
          <Sentence text={player.segments[j]?.text ?? segment.words.map((w) => w.t).join(" ")} words={segment.words} />
          <p className="font-mono text-sm text-ink-soft">/{segment.words.map((w) => w.ipa).join(" ")}/</p>
          <label className="mt-3 block text-sm font-semibold"><span className="sr-only">{copy.translation(segment.id)}</span><textarea name={`vi:${segment.id}`} rows={2} maxLength={500} defaultValue={segment.vi} aria-describedby={!segment.vi.trim() ? `missing-${segment.id}` : undefined} className={`${input} py-3`} /></label>
          {!segment.vi.trim() ? <p id={`missing-${segment.id}`} className="flex items-center gap-2 text-sm text-bad"><CircleAlert aria-hidden className="size-4" />{copy.missingVi}</p> : null}
          <details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 font-semibold">{copy.editWords}</summary><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{segment.words.map((word, i) => <div key={i} className="rounded-xl bg-mist p-3">
            <p className="font-semibold">{word.t}</p>{needsReview(word) ? <p className="text-sm text-ink-soft">{copy.editInReview}</p> : <IpaInput word={word} id={segment.id} index={i} />}
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name={`weak:${segment.id}:${i}`} value="1" defaultChecked={word.weak} className="size-5 accent-azure" />{copy.weak}: {word.t}</label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name={`link:${segment.id}:${i}`} value="1" defaultChecked={word.linkNext} className="size-5 accent-azure" />{copy.link}: {word.t}</label>
          </div>)}</div></details>
        </li>)}</ol></section>
        <section><h2 className={title}>{copy.vocab}</h2><p className="mt-2 text-sm text-ink-soft">{copy.vocabCount(vocab.length)}</p><div className="mt-4 flex flex-col gap-3">{vocab.map((item) => <div key={item.key} className="grid gap-3 rounded-2xl bg-mist p-4 md:grid-cols-[1fr_1fr_1.5fr_6rem_auto]">
          {([['term', 'vocabTerm', copy.term, 60], ['ipa', 'vocabIpa', copy.vocabIpa, 80], ['vi', 'vocabVi', copy.meaning, 120]] as const).map(([field, name, label, max]) => <label key={field} className="min-w-0 text-sm font-semibold">{label}<input name={name} value={item[field]} maxLength={max} className={`${input} ${field === "ipa" ? "font-mono" : ""}`} onChange={(e) => { const value = e.target.value; setVocab((old) => old.map((v) => v.key === item.key ? { ...v, [field]: value, startMs: field === "term" ? null : v.startMs, endMs: field === "term" ? null : v.endMs } : v)); }} /></label>)}
          <label className="text-sm font-semibold">{copy.sentence}<select name="vocabSegment" value={item.segmentId} className={input} onChange={(e) => { const segmentId = e.target.value; setVocab((old) => old.map((v) => v.key === item.key ? { ...v, segmentId, startMs: null, endMs: null } : v)); }}>{view.segments.map((s) => <option key={s.id}>{s.id}</option>)}</select></label>
          <div className="flex items-end gap-2"><button type="button" aria-label={copy.play(item.term)} disabled={savedVocab(item)?.startMs == null} onClick={() => play(item.key)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-ink hover:bg-azure/10 disabled:opacity-50"><Play aria-hidden className="size-5" /></button>{editable ? <button type="button" aria-label={copy.remove(item.term)} onClick={() => setVocab((old) => old.filter((v) => v.key !== item.key))} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-ink hover:bg-azure/10"><Trash2 aria-hidden className="size-5" /></button> : null}</div>
          <p className="text-sm font-semibold text-ink-soft tabular-nums md:col-span-5">{copy.lookupCountLine(lookupMap.get(normalizeTermKey(item.term)) ?? 0)}</p>
          {savedVocab(item)?.startMs == null ? <p className="text-sm text-bad md:col-span-5">{copy.notFound(item.term, item.segmentId)}</p> : null}
        </div>)}</div>
          {editable ? <div className="mt-4"><Button tone="mist" type="button" disabled={vocab.length >= 10} onClick={() => { const key = crypto.randomUUID(); setVocab((old) => [...old, { key, term: "", ipa: "", vi: "", segmentId: view.segments[0]?.id ?? "", startMs: null, endMs: null }]); }}>{copy.addVocab}</Button></div> : null}
        </section>
      </fieldset>
      <LookupStatsSection vocabTerms={view.vocab} lookupCounts={lookupCounts} />
      {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
      {state.status === "saved" ? <p role="status" className="text-good">{copy.saved}</p> : null}
      {editable ? <div><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.saving : copy.save}</Button></div> : null}
    </form>
    <audio ref={audio} preload="none" src={audioUrl} />
    <div><Button tone="mist" type="button" onClick={() => { if (open) preview.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" }); else setOpen(true); }}>{copy.bilingual}</Button><p className="mt-2 text-sm text-ink-soft">{copy.bilingualNote}</p></div>
    {open ? <div ref={preview}><LessonPlayer lesson={player} captionScope="captions" defaultCaptionMode="bi"><ForceBilingual /><Captions /></LessonPlayer></div> : null}
  </div>;
}
