"use client";

import { Play, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "../../../components/button-link";
import { Button } from "../../../components/ui/button";
import { vocabNotebookCopy as copy } from "../../../content/vocab";
import { StateNotice } from "../../admin/components/state-notice";
import type { VocabNotebookData } from "../notebook-data";
import { buildDueQueue, filterNotebookItems, type VocabNotebookItem, type VocabStatusFilter } from "../notebook-filter";
import { formatDueBadge } from "../sm2";
import { useClipPlayer } from "../use-clip-player";
import { Sentence, sentenceRange, VocabReviewSession } from "./vocab-review-session";

type Props = { data: VocabNotebookData; initialMode: "list" | "review"; initialTime: number };

export function VocabNotebook({ data, initialMode, initialTime }: Props) {
  const [items, setItems] = useState(data.items);
  const [now, setNow] = useState(() => new Date(initialTime));
  const [batch, setBatch] = useState(() => initialMode === "review" && data.dueCount
    ? { queue: buildDueQueue(data.items, now), total: data.dueCount, index: 0 } : null);
  const [query, setQuery] = useState("");
  const [lessonId, setLessonId] = useState("all");
  const [status, setStatus] = useState<VocabStatusFilter>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  function exit() {
    setNow(new Date());
    setBatch(null);
    window.history.replaceState(null, "", "/vocab");
  }

  const dueCount = items.filter(item => Date.parse(item.dueAt) <= now.getTime()).length;
  function start() {
    const queue = buildDueQueue(items, now);
    if (!queue.length) return exit();
    setBatch(previous => ({ queue, total: dueCount, index: (previous?.index ?? 0) + 1 }));
    window.history.replaceState(null, "", "/vocab?mode=review");
  }

  async function remove(id: string) {
    if (deletingId) return;
    setDeletingId(id);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/vocab/${id}`, { method: "DELETE" });
      if (response.status !== 204) throw Error();
      setItems(previous => previous.filter(item => item.id !== id));
    } catch {
      setDeleteError(id);
    } finally {
      setDeletingId(null);
    }
  }

  if (batch) return (
    <VocabReviewSession key={batch.index} initialQueue={batch.queue} totalDueCount={batch.total}
      learnerLevel={data.learnerLevel} speechThreshold={data.speechThreshold}
      onExit={exit} onStartNextBatch={start}
      onCardReviewed={updated => setItems(previous => previous.map(item =>
        item.id === updated.id ? { ...item, ...updated } : item))} />
  );

  const visible = filterNotebookItems(items, { query, lessonId, status, now });
  const inputStyle = "min-h-11 min-w-0 rounded-2xl border border-ink/10 bg-white px-4 py-3";
  return (
    <div className="space-y-8 text-ink">
      <header className="space-y-3">
        <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight sm:text-5xl">{copy.title}</h1>
        <p className="text-ink-soft">{copy.subtitle}</p>
      </header>
      {!items.length ? (
        <div className="space-y-6 rounded-3xl bg-mist p-8">
          <p>{copy.empty}</p>
          <ButtonLink href="/library">{copy.library}</ButtonLink>
        </div>
      ) : <>
        <section className="flex flex-col gap-4 rounded-3xl border border-ink/10 bg-mist p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold">{dueCount ? copy.due(dueCount) : copy.done}</h2>
            <p className="text-sm text-ink-soft">{copy.total(items.length)}</p>
          </div>
          {dueCount > 0 && <Button tone="blue" onClick={start} disabled={!!deletingId}>{copy.review(buildDueQueue(items, now).length)}</Button>}
        </section>
        <div className="flex flex-col gap-3 md:flex-row">
          <input type="search" className={`${inputStyle} flex-1`} aria-label={copy.search}
            placeholder={copy.search} value={query} onChange={event => setQuery(event.target.value)} />
          <select className={`${inputStyle} md:max-w-48`} aria-label={copy.lessons}
            value={lessonId} onChange={event => setLessonId(event.target.value)}>
            <option value="all">{copy.lessons}</option>
            {data.lessons.map(lesson => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
          </select>
          <div className="flex flex-wrap items-center gap-1">
            {(["all", "due", "scheduled"] as const).map(value => (
              <button key={value} aria-pressed={status === value} onClick={() => setStatus(value)}
                className="min-h-11 rounded-full px-3 text-sm font-semibold aria-pressed:bg-mist aria-pressed:text-azure">
                {copy.status[value]}
              </button>
            ))}
          </div>
        </div>
        {deleteError && <StateNotice tone="error" action={<Button onClick={() => remove(deleteError)}>{copy.retry}</Button>}>{copy.deleteError}</StateNotice>}
        {!visible.length ? (
          <StateNotice action={<Button onClick={() => { setQuery(""); setLessonId("all"); setStatus("all"); }}>{copy.reset}</Button>}>
            {copy.noResults}
          </StateNotice>
        ) : <WordList items={visible} now={now} deletingId={deletingId} remove={remove} />}
      </>}
    </div>
  );
}

function WordList({ items, now, deletingId, remove }: {
  items: VocabNotebookItem[]; now: Date; deletingId: string | null; remove: (id: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const { playing, play, stop, error } = useClipPlayer(audioRef);
  const [selected, setSelected] = useState<string | null>(null);

  function listen(item: VocabNotebookItem) {
    const audio = audioRef.current;
    const range = sentenceRange(item);
    if (!audio || !item.audioUrl || !range) return;
    if (audio.getAttribute("src") !== item.audioUrl || error) audio.src = item.audioUrl;
    setSelected(item.id);
    play(item.id, range);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <audio ref={audioRef} preload="none" />
      {items.map(item => {
        const badge = formatDueBadge(item.dueAt, now);
        const active = playing === item.id;
        return (
          <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-5 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-3">
              <h2 lang="en" className="font-display text-2xl font-bold">{item.term}</h2>
              {item.ipa && <span className="font-mono text-sm text-ink-soft">{item.ipa}</span>}
              <span className={`ml-auto rounded-full px-3 py-1 text-sm ${badge.isDue ? "bg-tangerine/15 text-ink" : "bg-mist text-ink-soft"}`}>{badge.label}</span>
            </div>
            {item.meaningVi && <p className="font-semibold">{item.meaningVi}</p>}
            <Sentence item={item} />
            <div className="mt-auto flex flex-wrap items-center gap-3 text-sm text-ink-soft">
              <span className="min-w-0 flex-1">{item.lessonTitle}</span>
              {sentenceRange(item) && <button onClick={() => listen(item)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-mist px-4 font-semibold text-azure">
                {active ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
                {active ? copy.stop : copy.play}
              </button>}
              <button aria-label={copy.remove(item.term)} disabled={!!deletingId} onClick={() => {
                if (!window.confirm(copy.confirm(item.term))) return;
                if (active) stop();
                remove(item.id);
              }} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-bad/10 hover:text-bad disabled:cursor-not-allowed disabled:opacity-50">
                <Trash2 aria-hidden className="size-5" />
              </button>
            </div>
            {error && selected === item.id && <StateNotice tone="error" action={<Button onClick={() => listen(item)}>{copy.retry}</Button>}>{copy.audioError}</StateNotice>}
          </article>
        );
      })}
    </div>
  );
}
