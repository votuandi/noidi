"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { saveTests, startTests } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { buttonBase, buttonTones } from "@/components/ui/button-tones";
import { adminCopy } from "@/content/admin";
import { DictationTest } from "@/features/tests/components/dictation-test";
import { GapTest } from "@/features/tests/components/gap-test";
import { McqTest } from "@/features/tests/components/mcq-test";
import {
  gradeDictation,
  type DictationSegment,
  type DictationWordTiming,
} from "@/features/tests/dictation";
import { gradeGaps } from "@/features/tests/gaps";
import { gradeMcq, type McqFullQuestion } from "@/features/tests/mcq";
import type { SummaryFull } from "@/features/tests/summary";
import type { ActionState } from "../pipeline/types";
import { issuesFor, TESTS_PARTS, type Issue, type TestsEdits, type TestsPart } from "../tests-state";
import { IssueList, RuleBadge } from "./rule-badge";
import { StateNotice } from "./state-notice";
import { SummaryTryPanel } from "./summary-try-panel";

const copy = adminCopy.testsTab;
const field = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink disabled:opacity-60";
const area = "mt-1.5 w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-base text-ink disabled:opacity-60";
const card = "rounded-2xl border border-ink/10 p-5";
const LETTERS = ["A", "B", "C", "D"];
export type TestsSegment = { id: string; text: string; words: string[]; wordTimings?: DictationWordTiming[]; startMs: number; endMs: number; vi?: string };
export type RegenParams = { provider: string; model: string; effort: string };
type SectionProps<K extends TestsPart> = { value: TestsEdits[K]; onChange: (next: TestsEdits[K]) => void; segments: TestsSegment[]; issues: Issue[]; editable: boolean };

const replaceAt = <T,>(list: T[], index: number, patch: Partial<T>) => list.map((item, i) => i === index ? { ...item, ...patch } : item);
const countWords = (text: string) => text.trim() ? text.trim().split(/\s+/).length : 0;

function SegmentSelect({ label, value, segments, disabled, onChange }: { label: string; value: string; segments: TestsSegment[]; disabled: boolean; onChange: (id: string) => void }) {
  return <label className="block text-sm font-semibold text-ink">{label}<select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={field}>
    {segments.map((s) => <option key={s.id} value={s.id}>{copy.sentenceLabel(s.id, s.text)}</option>)}</select></label>;
}
function Heading({ id, part, issues, editable, extra }: { id: string; part: TestsPart; issues: Issue[]; editable: boolean; extra?: ReactNode }) {
  const own = issuesFor(issues, part, null);
  return <div><div className="flex flex-wrap items-center gap-3"><h2 id={id} className="font-display text-2xl font-bold text-ink">{copy.sections[part]}</h2><RuleBadge issues={own} />
    {editable ? <button type="submit" form={`regen-${part}`} className={`${buttonBase} ${buttonTones.outlineInk}`}>{copy.regeneratePart}</button> : null}{extra}</div><IssueList issues={own} /></div>;
}
function ItemTitle({ title, issues, part, id }: { title: string; issues: Issue[]; part: TestsPart; id: string }) {
  const own = issuesFor(issues, part, id);
  return <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-semibold text-ink">{title}</h3><RuleBadge issues={own} /></div><IssueList issues={own} /></div>;
}

function McqSection({ value, onChange, segments, issues, editable, audioUrl, durationMs }: SectionProps<"mcq"> & { audioUrl: string | null; durationMs: number }) {
  const [trying, setTrying] = useState(false);
  const fullQuestions: McqFullQuestion[] = value.map((q) => {
    const seg = segments.find((s) => s.id === q.segmentId);
    return {
      id: q.id,
      kind: q.kind,
      question: q.question,
      options: [q.options[0] ?? "", q.options[1] ?? "", q.options[2] ?? "", q.options[3] ?? ""],
      answer: q.answer,
      segmentId: q.segmentId,
      startMs: seg?.startMs ?? 0,
      endMs: seg?.endMs ?? 0,
      explanation: q.explanation,
    };
  });
  return <section aria-labelledby="tests-mcq" className="flex flex-col gap-4"><Heading id="tests-mcq" part="mcq" issues={issues} editable={editable} extra={<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTryMcq : copy.tryMcq}</Button>} />
    {trying ? <McqTest
      mode="preview"
      audioUrl={audioUrl}
      durationMs={durationMs}
      questions={fullQuestions.map(({ id, kind, question, options }) => ({ id, kind, question, options }))}
      onSubmit={async (answers) => gradeMcq(fullQuestions, answers, segments)}
    /> : null}
    {value.map((q, i) => <div key={q.id} className={`${card} flex flex-col gap-4`}>
      <ItemTitle title={`${q.id} · ${copy.mcqKinds[q.kind]}`} issues={issues} part="mcq" id={q.id} />
      <label className="block text-sm font-semibold text-ink">{copy.questionKind}<select value={q.kind} disabled={!editable} className={field} onChange={(e) => onChange(replaceAt(value, i, { kind: e.target.value as typeof q.kind }))}>
        {Object.entries(copy.mcqKinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
      <label className="block text-sm font-semibold text-ink">{copy.question}<textarea value={q.question} maxLength={300} rows={2} disabled={!editable} className={area} onChange={(e) => onChange(replaceAt(value, i, { question: e.target.value }))} /></label>
      <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="text-sm font-semibold text-ink">{copy.options}</legend>
        {q.options.map((option, o) => <div key={o} className="flex items-center gap-2">
          <label className="flex size-11 shrink-0 items-center justify-center"><input type="radio" name={`answer-${q.id}`} checked={q.answer === o} disabled={!editable} aria-label={copy.correct(LETTERS[o])} className="size-5 accent-azure" onChange={() => onChange(replaceAt(value, i, { answer: o }))} /></label>
          <input value={option} maxLength={200} disabled={!editable} aria-label={copy.option(LETTERS[o])} className={`${field} mt-0`} onChange={(e) => onChange(replaceAt(value, i, { options: q.options.map((x, k) => k === o ? e.target.value : x) }))} /></div>)}
      </fieldset>
      <SegmentSelect label={copy.evidenceSegment} value={q.segmentId} segments={segments} disabled={!editable} onChange={(id) => onChange(replaceAt(value, i, { segmentId: id }))} />
      <label className="block text-sm font-semibold text-ink">{copy.evidenceQuote}<input value={q.evidence} maxLength={300} disabled={!editable} className={field} onChange={(e) => onChange(replaceAt(value, i, { evidence: e.target.value }))} /></label>
      <label className="block text-sm font-semibold text-ink">{copy.explanation}<textarea value={q.explanation ?? ""} maxLength={400} rows={2} disabled={!editable} className={area} onChange={(e) => onChange(replaceAt(value, i, { explanation: e.target.value }))} /></label>
      {editable ? <div><Button tone="outlineInk" onClick={() => onChange(value.filter((_, k) => k !== i))}>{copy.removeQuestion}</Button></div> : null}
    </div>)}</section>;
}

function GapsSection({ value, onChange, segments, issues, editable, audioUrl }: SectionProps<"gaps"> & { audioUrl: string | null }) {
  const [trying, setTrying] = useState(false);
  return <section aria-labelledby="tests-gaps" className="flex flex-col gap-4">
    <Heading id="tests-gaps" part="gaps" issues={issues} editable={editable} extra={<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTryGaps : copy.tryGaps}</Button>} />
    {trying ? <GapTest
      mode="preview"
      audioUrl={audioUrl}
      segments={segments}
      gaps={value.map(({ id, segmentId, wordStart, wordCount }) => ({ id, segmentId, wordStart, wordCount }))}
      onSubmit={async (answers) => gradeGaps(value, answers)}
    /> : null}
    {value.map((g, i) => {
      const words = segments.find((s) => s.id === g.segmentId)?.words ?? [];
      const maxCount = Math.max(1, words.length - g.wordStart);
      return <div key={g.id} className={`${card} flex flex-col gap-4`}>
        <ItemTitle title={g.id} issues={issues} part="gaps" id={g.id} />
        <p lang="en" className="text-base text-ink">{words.slice(0, g.wordStart).join(" ")} <mark className="rounded-md bg-sun/60 px-1 text-ink">{words.slice(g.wordStart, g.wordStart + g.wordCount).join(" ")}</mark> {words.slice(g.wordStart + g.wordCount).join(" ")}</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem_7rem]">
          <SegmentSelect
            label={copy.gapSegment}
            value={g.segmentId}
            segments={segments}
            disabled={!editable}
            onChange={(nextId) => {
              const nextWords = segments.find((s) => s.id === nextId)?.words ?? [];
              const nextStart = Math.min(g.wordStart, Math.max(0, nextWords.length - 1));
              const nextCount = Math.min(g.wordCount, Math.max(1, nextWords.length - nextStart));
              onChange(replaceAt(value, i, { segmentId: nextId, wordStart: nextStart, wordCount: nextCount }));
            }}
          />
          <label className="block text-sm font-semibold text-ink">{copy.gapWordStart}<select
            value={g.wordStart}
            disabled={!editable || words.length === 0}
            className={field}
            onChange={(e) => {
              const nextStart = Number(e.target.value);
              const nextCount = Math.min(g.wordCount, Math.max(1, words.length - nextStart));
              onChange(replaceAt(value, i, { wordStart: nextStart, wordCount: nextCount }));
            }}
          >{words.map((w, wi) => <option key={wi} value={wi}>{copy.gapWordOption(wi, w)}</option>)}</select></label>
          <label className="block text-sm font-semibold text-ink">{copy.gapWordCount}<select
            value={g.wordCount}
            disabled={!editable || words.length === 0}
            className={field}
            onChange={(e) => onChange(replaceAt(value, i, { wordCount: Number(e.target.value) }))}
          >{[1, 2, 3, 4].filter((n) => n <= maxCount).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>
        <label className="block text-sm font-semibold text-ink">{copy.gapKind}<select value={g.kind} disabled={!editable} className={field} onChange={(e) => onChange(replaceAt(value, i, { kind: e.target.value as typeof g.kind }))}>
          {Object.entries(copy.gapKinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        <label className="block text-sm font-semibold text-ink">{copy.gapAnswers}<input defaultValue={g.answers.join(", ")} disabled={!editable} className={field}
          onChange={(e) => onChange(replaceAt(value, i, { answers: e.target.value.split(",").map((a) => a.trim().slice(0, 60)).filter(Boolean).slice(0, 10) }))} /></label>
        {editable ? <div><Button tone="outlineInk" onClick={() => onChange(value.filter((_, k) => k !== i))}>{copy.removeGap}</Button></div> : null}
      </div>;
    })}</section>;
}

function DictationSection({ value, onChange, segments, issues, editable, audioUrl }: SectionProps<"dictation"> & { audioUrl: string | null }) {
  const [trying, setTrying] = useState(false);
  const dictationSegments: DictationSegment[] = segments.map((s) => ({
    id: s.id,
    text: s.text,
    startMs: s.startMs,
    endMs: s.endMs,
    words: s.wordTimings ?? s.words.map((t) => ({ t, s: s.startMs, e: s.endMs })),
  }));

  const handleAddSentence = () => {
    const usedIds = new Set(value.map((d) => d.segmentId));
    const nextSegmentId = segments.find((s) => !usedIds.has(s.id))?.id ?? segments[0]?.id;
    if (!nextSegmentId) return;
    let maxNum = 0;
    for (const d of value) {
      const m = /^d(\d+)$/.exec(d.id);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    onChange([...value, { id: `d${maxNum + 1}`, segmentId: nextSegmentId }]);
  };

  return <section aria-labelledby="tests-dictation" className="flex flex-col gap-4">
    <Heading id="tests-dictation" part="dictation" issues={issues} editable={editable} extra={<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTryDictation : copy.tryDictation}</Button>} />
    {trying ? <DictationTest
      mode="preview"
      audioUrl={audioUrl}
      items={value}
      segments={dictationSegments}
      onSubmit={async (answers) => gradeDictation(value, dictationSegments, answers)}
    /> : null}
    {value.map((d, i) => <div key={d.id} className={`${card} flex flex-col gap-4`}>
      <ItemTitle title={d.id} issues={issues} part="dictation" id={d.id} />
      <SegmentSelect label={copy.dictationSegment} value={d.segmentId} segments={segments} disabled={!editable} onChange={(id) => onChange(replaceAt(value, i, { segmentId: id }))} />
      <p className="text-sm text-ink-soft">{copy.wordCount(segments.find((s) => s.id === d.segmentId)?.words.length ?? 0)}</p>
      {editable ? <div><Button tone="outlineInk" onClick={() => onChange(value.filter((_, k) => k !== i))}>{copy.removeSentence}</Button></div> : null}
    </div>)}
    {editable && value.length < 5 && segments.length > 0 ? (
      <div><Button tone="mist" onClick={handleAddSentence}>{copy.addSentence}</Button></div>
    ) : null}
  </section>;
}

function SummarySection({ value, onChange, segments, issues, editable }: SectionProps<"summary">) {
  const [trying, setTrying] = useState(false);
  const patch = (next: Partial<typeof value>) => onChange({ ...value, ...next });
  const trySummary: SummaryFull = {
    prompt: value.prompt,
    lang: value.lang === "vi" ? "vi" : "en",
    keyPoints: value.keyPoints.map((kp) => ({
      text: kp.text,
      weight: kp.weight === 1 || kp.weight === 2 || kp.weight === 3 ? kp.weight : 1,
    })),
    sample: value.sample,
  };
  const transcript = segments.map((s) => s.text).join(" ");
  return <section aria-labelledby="tests-summary" className="flex flex-col gap-4">
    <Heading id="tests-summary" part="summary" issues={issues} editable={editable} extra={<Button tone="mist" onClick={() => setTrying((v) => !v)}>{trying ? copy.closeTrySummary : copy.trySummary}</Button>} />
    {trying ? <SummaryTryPanel summary={trySummary} transcript={transcript} /> : null}
    <div className={`${card} flex flex-col gap-4`}>
      <label className="block text-sm font-semibold text-ink">{copy.summaryPrompt}<textarea value={value.prompt} maxLength={500} rows={3} disabled={!editable} className={area} onChange={(e) => patch({ prompt: e.target.value })} /></label>
      <p className="text-sm text-ink-soft">{copy.writeIn(value.lang)}</p>
      {value.keyPoints.map((p, i) => <div key={i} className="grid gap-3 sm:grid-cols-[1fr_auto_12rem]">
        <label className="block text-sm font-semibold text-ink">{copy.keyPoint(i + 1)}<input value={p.text} maxLength={200} disabled={!editable} className={field} onChange={(e) => patch({ keyPoints: replaceAt(value.keyPoints, i, { text: e.target.value }) })} /></label>
        <label className="block text-sm font-semibold text-ink">{copy.weight}<select value={p.weight} disabled={!editable} className={field} onChange={(e) => patch({ keyPoints: replaceAt(value.keyPoints, i, { weight: Number(e.target.value) }) })}>{[1, 2, 3].map((w) => <option key={w}>{w}</option>)}</select></label>
        <label className="block text-sm font-semibold text-ink">{copy.relatedSegments}<input defaultValue={p.segmentIds.join(", ")} disabled={!editable} className={field} onChange={(e) => patch({ keyPoints: replaceAt(value.keyPoints, i, { segmentIds: e.target.value.split(/[\s,]+/).filter(Boolean) }) })} /></label>
      </div>)}
      <label className="block text-sm font-semibold text-ink">{copy.sample}<textarea value={value.sample} lang={value.lang} rows={5} disabled={!editable} className={area} onChange={(e) => patch({ sample: e.target.value })} /></label>
      <p className="text-sm text-ink-soft">{copy.sampleCount(countWords(value.sample))}</p>
    </div></section>;
}

function ShadowSection({ value, onChange, segments, issues, editable }: SectionProps<"shadow">) {
  const byId = new Map(segments.map((s) => [s.id, s]));
  const toggle = (id: string, on: boolean) => {
    if (on) {
      if (!value.includes(id)) onChange([...value, id]);
    } else {
      onChange(value.filter((x) => x !== id));
    }
  };
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return <section aria-labelledby="tests-shadow" className="flex flex-col gap-4"><Heading id="tests-shadow" part="shadow" issues={issues} editable={editable} />
    <div className={`${card} flex flex-col gap-5 bg-white`}>
      {value.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-ink">{copy.shadowOrderTitle}</h3>
          <ol className="flex flex-col gap-2">
            {value.map((id, index) => {
              const seg = byId.get(id);
              return (
                <li key={id} className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-mist/40 px-3.5 py-2">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="text-sm font-bold text-ink-soft">{index + 1}.</span>
                    <span className="shrink-0 font-mono text-xs font-semibold text-azure">{id}</span>
                    <span lang="en" className="truncate text-sm text-ink">{seg?.text ?? ""}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!editable || index === 0}
                      aria-label={copy.shadowMoveUp(id)}
                      onClick={() => move(index, -1)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-ink/15 bg-mist/60 text-ink transition hover:bg-mist disabled:opacity-40"
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!editable || index === value.length - 1}
                      aria-label={copy.shadowMoveDown(id)}
                      onClick={() => move(index, 1)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-ink/15 bg-mist/60 text-ink transition hover:bg-mist disabled:opacity-40"
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
      <div className="flex flex-col border-t border-ink/10 pt-3">
        {segments.map((s) => <label key={s.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={value.includes(s.id)} disabled={!editable} className="size-5 shrink-0 accent-azure" onChange={(e) => toggle(s.id, e.target.checked)} /><span lang="en" className="text-base text-ink">{s.id} {s.text}</span></label>)}
        <p className="mt-2 text-sm text-ink-soft">{copy.shadowCount(value.length)}</p>
      </div>
    </div></section>;
}

function RegenForms({ slug, params }: { slug: string; params: RegenParams }) {
  const [state, action] = useActionState<ActionState, FormData>(startTests, { status: "idle" });
  return <>{TESTS_PARTS.map((part) => <form key={part} id={`regen-${part}`} action={action}>
    <input type="hidden" name="slug" value={slug} /><input type="hidden" name="part" value={part} /><input type="hidden" name="provider" value={params.provider} /><input type="hidden" name="model" value={params.model} /><input type="hidden" name="effort" value={params.effort} /><input type="hidden" name="overwrite" value="0" />
  </form>)}{state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}</>;
}

export function TestsEditor({ slug, initial, segments, audioUrl, durationMs, issues, editable, regen }: { slug: string; initial: TestsEdits; segments: TestsSegment[]; audioUrl: string | null; durationMs: number; issues: Issue[]; editable: boolean; regen: RegenParams | null }) {
  const [edits, setEdits] = useState<TestsEdits>(initial);
  const [state, action, pending] = useActionState<ActionState, FormData>(saveTests, { status: "idle" });
  const set = <K extends TestsPart>(part: K) => (next: TestsEdits[K]) => setEdits((prev) => ({ ...prev, [part]: next }));
  const common = { segments, issues, editable };
  return <div className="flex flex-col gap-8">
    <McqSection value={edits.mcq} onChange={set("mcq")} audioUrl={audioUrl} durationMs={durationMs} {...common} />
    <GapsSection value={edits.gaps} onChange={set("gaps")} audioUrl={audioUrl} {...common} />
    <DictationSection value={edits.dictation} onChange={set("dictation")} audioUrl={audioUrl} {...common} />
    <SummarySection value={edits.summary} onChange={set("summary")} {...common} />
    <ShadowSection value={edits.shadow} onChange={set("shadow")} {...common} />
    {editable ? (
      /* Tách form lưu khỏi các section (và bảng Làm thử) để bấm Enter trong ô nhập không tự lưu tests.json. */
      <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); startTransition(() => action(data)); }} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="payload" value={JSON.stringify(edits)} />
        {state.status === "error" && state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
        {state.status === "saved" ? <p role="status" className="text-base font-semibold text-good">{copy.saved}</p> : null}
        <div><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.saving : copy.save}</Button></div>
      </form>
    ) : null}
    {editable && regen ? <RegenForms slug={slug} params={regen} /> : null}
  </div>;
}
