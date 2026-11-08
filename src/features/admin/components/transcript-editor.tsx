"use client";
import { useCallback, useId, useState, useTransition } from "react";
import { CircleAlert, CircleCheck, Pencil, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playerCopy } from "@/content/player";
import { saveTranscript } from "@/app/admin/lessons/[slug]/preview/actions";
import { Captions } from "@/features/player/components/captions";
import { LessonPlayer } from "@/features/player/components/lesson-player";
import { usePlayer } from "@/features/player/components/player-context";
import { editIssues, issueMessage, STEP_MS, type EditIssue, type TranscriptEdit } from "@/features/player/transcript-edit";
import type { PlayerLesson, PlayerSegment } from "@/features/player/controls";
import { StateNotice } from "./state-notice";
const copy = playerCopy.edit;
type Selected = { segment: number; word: number };
const editOf = (segment: PlayerSegment): TranscriptEdit => ({ id: segment.id, text: segment.text, words: segment.words.map(({t,s,e})=>({t,s,e})) });
function EditorBody({ draft, editing, setEditing, selected, onWord, change, issues, pending }: {
  draft: PlayerSegment[]; editing: boolean; setEditing(v: boolean): void; selected: Selected | null;
  onWord(segment: number, word: number): void;
  change(selected: Selected, patch: { text?: string; t?: string; s?: number; e?: number }): void;
  issues: EditIssue[]; pending: boolean;
}) {
  const player = usePlayer();
  const fieldId = useId();
  const segment = selected ? draft[selected.segment] : null;
  const word = selected && segment ? segment.words[selected.word] : null;
  const field = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-base text-ink";
  const small = "min-h-11 rounded-full bg-mist px-4 text-sm font-semibold text-ink";
  return <>
    <button type="button" aria-pressed={editing} disabled={pending} onKeyDown={e=>{if(e.key === " ") e.preventDefault();}} onClick={()=>{setEditing(!editing);if(!editing && player.captionMode === "off") player.setCaptionMode("en");}} className={`inline-flex min-h-11 items-center gap-2 self-start rounded-full px-4 text-sm font-semibold ${editing ? "bg-ink text-white" : "bg-white text-ink"}`}><Pencil className="size-4" />{copy.toggle}</button>
    <Captions onWord={editing && !pending ? onWord : undefined} selected={selected} issues={issues} />
    {editing ? selected && segment && word ? <div className="flex flex-col gap-3 rounded-2xl bg-white p-4">
      <p className="text-sm font-semibold text-ink">{playerCopy.sentence(selected.segment + 1, draft.length)} · {segment.speakerLabel}</p>
      {/* Nhãn tách khỏi ô: label bọc ô làm tên truy cập kèm cả giá trị của ô. */}
      <div className="flex flex-col gap-2"><label htmlFor={`${fieldId}-sentence`} className="text-sm font-semibold text-ink">{copy.sentence}</label><textarea id={`${fieldId}-sentence`} lang="en" rows={2} disabled={pending} value={segment.text} className={field} onChange={e=>change(selected,{text:e.target.value})} /></div>
      <div className="flex flex-col gap-2"><label htmlFor={`${fieldId}-word`} className="text-sm font-semibold text-ink">{copy.word}</label><input id={`${fieldId}-word`} lang="en" disabled={pending} value={word.t} className={field} onChange={e=>change(selected,{t:e.target.value})} /></div>
      <div className="flex flex-wrap gap-3">{(["s","e"] as const).map(key=><div key={key} className="flex flex-wrap items-center gap-2 text-sm text-ink tabular-nums"><span>{key === "s" ? copy.start : copy.end} {word[key].toLocaleString("vi-VN")} ms</span>{([-1,1] as const).map(direction=><button key={direction} type="button" disabled={pending} aria-label={key === "s" ? direction < 0 ? copy.startBack : copy.startForward : direction < 0 ? copy.endBack : copy.endForward} className={small} onClick={()=>change(selected,{[key]:word[key] + direction * STEP_MS})}>{direction < 0 ? "−10" : "+10"}</button>)}</div>)}</div>
      <div className="flex flex-wrap gap-2"><button type="button" className={`inline-flex items-center gap-2 ${small}`} disabled={word.s >= word.e || word.s < 0} onClick={()=>player.playRange(word.s,word.e)}><Play className="size-4" />{copy.listenWord}</button><button type="button" className={`inline-flex items-center gap-2 ${small}`} onClick={()=>player.playRange(segment.startMs,segment.endMs)}><Play className="size-4" />{copy.listenSentence}</button></div>
      {issues.filter(issue=>issue.segmentId === segment.id).map((issue,i)=><p key={i} className="flex items-center gap-2 text-sm text-bad"><CircleAlert className="size-4 shrink-0" />{issueMessage(issue,{word:segment.words[issue.wordIndex ?? 0]?.t ?? "",sentence:selected.segment+1})}</p>)}
    </div> : <p className="text-sm text-ink-soft">{copy.choose}</p> : null}
  </>;
}
export function TranscriptEditor({ slug, lesson, source, base, canSave, reason }: { slug: string; lesson: PlayerLesson; source: "local" | "db"; base: string; canSave: boolean; reason: string | null }) {
  const [original,setOriginal] = useState(lesson.segments);
  const [draft,setDraft] = useState(lesson.segments);
  const [currentBase,setBase] = useState(base);
  const [editing,setEditing] = useState(false);
  const [selected,setSelected] = useState<Selected | null>(null);
  const [pending,startTransition] = useTransition();
  const [error,setError] = useState<string | null>(null);
  const [message,setMessage] = useState<string | null>(null);
  const changed = draft.filter((segment,i)=>JSON.stringify(editOf(segment)) !== JSON.stringify(editOf(original[i])));
  const issues = changed.flatMap(segment=>editIssues(editOf(segment),segment));
  const onWord = useCallback((segment:number,word:number)=>setSelected({segment,word}),[]);
  const change = useCallback((selected: Selected, patch: { text?: string; t?: string; s?: number; e?: number })=>{
    setDraft(previous=>previous.map((segment,i)=>i !== selected.segment ? segment : {
      ...segment, text: patch.text ?? segment.text,
      words: segment.words.map((word,j)=>j !== selected.word ? word : {...word,t:patch.t ?? word.t,s:patch.s ?? word.s,e:patch.e ?? word.e})
    }));
    setMessage(null); setError(null);
  },[]);
  const save = ()=>{
    const snapshot = draft;
    startTransition(async()=>{
      const result = await saveTranscript({slug,source,base:currentBase,segments:changed.map(editOf)});
      if (!result.ok) {setError(result.error);return;}
      setOriginal(snapshot); setError(null);
      if (result.source === "db") {setBase(String(result.version));setMessage(copy.savedDb(result.version));}
      else setMessage(copy.savedLocal);
    });
  };
  return <div className="flex flex-col gap-4">
    <LessonPlayer lesson={{...lesson,segments:draft}} captionScope="preview"><EditorBody draft={draft} editing={editing} setEditing={setEditing} selected={selected} onWord={onWord} change={change} issues={issues} pending={pending} /></LessonPlayer>
    {editing ? <div className="flex flex-wrap items-center gap-3 text-sm text-ink"><span>{copy.changes(changed.length)}</span><Button tone="outlineInk" disabled={pending || !changed.length} onClick={()=>{setDraft(original);setError(null);setMessage(null);}}>{copy.cancel}</Button><Button tone="blue" disabled={!changed.length || issues.length > 0 || pending || !canSave} onClick={save}>{pending ? copy.saving : copy.save}</Button>{!canSave && reason ? <p className="text-sm text-ink-soft">{reason}</p> : null}</div> : null}
    {message ? <p role="status" className="flex items-center gap-2 text-sm text-good"><CircleCheck className="size-4" />{message}</p> : null}
    {error ? <StateNotice tone="error">{error}</StateNotice> : null}
  </div>;
}
