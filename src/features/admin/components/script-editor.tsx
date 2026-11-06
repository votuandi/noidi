"use client";

import { useActionState, useState } from "react";
import { TriangleAlert, X } from "lucide-react";
import { saveScript } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ScriptView, ScriptState } from "../content-dir";
import type { ActionState, ScriptEdits } from "../pipeline/types";
import { StateNotice } from "./state-notice";

const copy = adminCopy.scriptTab;
const input = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";

export function ScriptReadOnly({ script }: { script: ScriptView }) {
  const speakers = new Map(script.speakers.map((speaker) => [speaker.id, speaker.name]));
  return <div className="flex flex-col gap-6"><ol className="flex flex-col gap-4">{script.lines.map((line) => <li key={line.id}><p className="text-sm font-semibold text-ink-soft">{speakers.get(line.speaker) ?? line.speaker}</p><p lang="en" className="text-lg leading-relaxed text-ink">{line.text}</p></li>)}</ol>
    <div><h3 className="font-semibold text-ink">{adminCopy.vocabulary}</h3><ul className="mt-3 flex flex-wrap gap-2">{script.vocab.map((word, i) => <li key={i} lang="en" className="rounded-full bg-mist px-3 py-1 text-sm text-ink">{word.term}</li>)}</ul></div>
    <div><h3 className="font-semibold text-ink">{adminCopy.keyPoints}</h3><ul lang="en" className="mt-3 flex list-disc flex-col gap-2 pl-5 text-base">{script.keyPoints.map((point, i) => <li key={i}>{point}</li>)}</ul></div>
    <ScriptFocus script={script} />
  </div>;
}
function ScriptFocus({ script }: { script: ScriptView }) {
  return <div><h3 className="font-semibold text-ink">{adminCopy.focus}</h3><ul className="mt-3 flex flex-col gap-2 text-base text-ink">{script.focus.map((focus, i) => <li key={i} lang="en">{adminCopy.focusLine(focus.point, focus.lineIds)}</li>)}</ul></div>;
}

export function ScriptEditor({ slug, script, scriptState }: { slug: string; script: ScriptView; scriptState: ScriptState }) {
  const [edits, setEdits] = useState<ScriptEdits>(() => ({ lines: script.lines, vocab: script.vocab, keyPoints: script.keyPoints }));
  const [baseline, setBaseline] = useState(() => JSON.stringify({ lines: script.lines, vocab: script.vocab, keyPoints: script.keyPoints }));
  const [state, action, pending] = useActionState<ActionState, FormData>(async (prev, data) => {
    const submitted = JSON.stringify(edits);
    const result = await saveScript(prev, data);
    if (result.status === "saved") setBaseline(submitted);
    return result;
  }, { status: "idle" });
  const names = new Map(script.speakers.map((s) => [s.id, s.name]));
  const changed = JSON.stringify(edits) !== baseline;
  return <form action={action} className="flex flex-col gap-6"><input type="hidden" name="slug" value={slug} />
    {scriptState === "approved" ? <p className="flex gap-2 text-sm text-warn"><TriangleAlert aria-hidden className="size-5 shrink-0" />{copy.approvalReset}</p> : null}
    <fieldset disabled={pending} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">{edits.lines.map((line, i) => <div key={line.id}><input type="hidden" name="lineIds" value={line.id} /><input type="hidden" name={`speaker:${line.id}`} value={line.speaker} /><label htmlFor={`line-${line.id}`} className="text-sm font-semibold text-ink-soft">{names.get(line.speaker) ?? line.speaker}{adminCopy.separator}{line.id}</label>
        <textarea id={`line-${line.id}`} name={`line:${line.id}`} lang="en" rows={2} required maxLength={400} value={line.text} className={`${input} mt-1.5 field-sizing-content py-3`} onChange={(e) => { const text = e.target.value; setEdits((old) => ({ ...old, lines: old.lines.map((item, n) => n === i ? { ...item, text } : item) })); }} />
      </div>)}</div>
      <div><h3 className="font-semibold text-ink">{adminCopy.vocabulary}</h3><div className="mt-3 flex flex-col gap-3">{edits.vocab.map((word, i) => <div key={i} className="flex items-center gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">{copy.word(i + 1)}</span><input name="vocabTerm" lang="en" required maxLength={60} className={input} value={word.term} onChange={(e) => { const term = e.target.value; setEdits((old) => ({ ...old, vocab: old.vocab.map((v, n) => n === i ? { ...v, term } : v) })); }} /></label>
        <label><span className="sr-only">{copy.line(i + 1)}</span><select className={input} name="vocabLine" value={word.lineId} onChange={(e) => { const lineId = e.target.value; setEdits((old) => ({ ...old, vocab: old.vocab.map((v, n) => n === i ? { ...v, lineId } : v) })); }}>{edits.lines.map((line) => <option key={line.id}>{line.id}</option>)}</select></label>
        <button type="button" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink disabled:opacity-50" disabled={edits.vocab.length <= 6} aria-label={copy.removeWord(word.term)} onClick={() => setEdits((old) => ({ ...old, vocab: old.vocab.filter((_, n) => n !== i) }))}><X className="size-5" aria-hidden /></button>
      </div>)}</div><div className="mt-3"><Button tone="outlineInk" disabled={edits.vocab.length >= 10} onClick={() => setEdits((old) => ({ ...old, vocab: [...old.vocab, { term: "", lineId: old.lines[0].id }] }))}>{copy.addWord}</Button></div></div>
      <div><h3 className="font-semibold text-ink">{adminCopy.keyPoints}</h3><div className="mt-3 flex flex-col gap-3">{edits.keyPoints.map((point, i) => <div key={i} className="flex gap-2"><label className="min-w-0 flex-1"><span className="sr-only">{copy.point(i + 1)}</span><input className={input} lang="en" name="keyPoint" required maxLength={200} value={point} onChange={(e) => { const next = e.target.value; setEdits((old) => ({ ...old, keyPoints: old.keyPoints.map((v, n) => n === i ? next : v) })); }} /></label><button type="button" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink disabled:opacity-50" disabled={edits.keyPoints.length <= 3} aria-label={copy.removePoint(i + 1)} onClick={() => setEdits((old) => ({ ...old, keyPoints: old.keyPoints.filter((_, n) => n !== i) }))}><X className="size-5" aria-hidden /></button></div>)}</div><div className="mt-3"><Button tone="outlineInk" disabled={edits.keyPoints.length >= 5} onClick={() => setEdits((old) => ({ ...old, keyPoints: [...old.keyPoints, ""] }))}>{copy.addPoint}</Button></div></div>
    </fieldset>
    <ScriptFocus script={script} />
    {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
    {state.status === "saved" ? <p role="status" className="text-sm text-ink">{copy.saved}</p> : null}
    <div><Button tone="blue" type="submit" disabled={!changed || pending}>{pending ? copy.saving : copy.save}</Button></div>
  </form>;
}
