"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { startScript } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ActionState, PipelineOptions, ScriptRunEntry, ScriptLock, AnnotateLock, TestsLock } from "../pipeline/types";
import { StateNotice } from "./state-notice";
import { RunPoller } from "./run-poller";

const copy = adminCopy.pipeline;
const input = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";
type PanelProps = { slug: string; hasScript: boolean; options: PipelineOptions; latest: ScriptRunEntry | null };

export function RunningScript({ run, label }: { run: ScriptLock | AnnotateLock | TestsLock; label: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(run.startedAt)) / 1000)));
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [run.startedAt]);
  return <div role="status" className="flex gap-3 rounded-2xl border border-azure/30 bg-mist p-5">
    <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-azure motion-reduce:animate-none" />
    <div><p className="font-semibold">{run.kind === "annotate" ? adminCopy.captionsTab.running : run.kind === "tests" ? adminCopy.testsTab.running : copy.running}</p><p className="text-sm text-ink-soft">{label}{adminCopy.separator}{run.model}{adminCopy.separator}<span aria-live="off">{copy.elapsed(Math.floor(elapsed / 60), String(elapsed % 60).padStart(2, "0"))}</span></p><p className="mt-1.5 text-sm text-ink-soft">{copy.canLeave}</p></div><RunPoller />
  </div>;
}

function RetryRun({ slug, latest, hasScript }: { slug: string; latest: ScriptRunEntry; hasScript: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(startScript, { status: "idle" });
  return <div className="flex flex-col gap-3"><StateNotice tone="error" action={latest.retryable || latest.result === "interrupted" ? <form action={action}>
    <input type="hidden" name="slug" value={slug} /><input type="hidden" name="provider" value={latest.provider} /><input type="hidden" name="model" value={latest.model} /><input type="hidden" name="effort" value={latest.effort} /><input type="hidden" name="force" value={hasScript ? "1" : "0"} />
    <Button tone="outlineInk" type="submit" disabled={pending}>{pending ? copy.running : copy.retry}</Button>
  </form> : undefined}>{latest.message ?? copy.results[latest.result]}</StateNotice>{state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}</div>;
}

export function ScriptRunPanel({ slug, hasScript, options, latest }: PanelProps) {
  const available = options.providers.filter((p) => p.hasKey);
  const preferred = available.find((p) => p.name === options.defaultProvider) ?? available[0];
  const [provider, setProvider] = useState(preferred?.name ?? "");
  const [model, setModel] = useState(preferred?.defaultModel ?? "");
  const [state, action, pending] = useActionState<ActionState, FormData>(startScript, { status: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const force = useRef<HTMLInputElement>(null);
  if (!available.length) return <StateNotice tone="error">{copy.noKeys}</StateNotice>;
  return <div className="flex flex-col gap-6">
    {latest && latest.result !== "ok" ? <RetryRun slug={slug} latest={latest} hasScript={hasScript} /> : null}
    <form ref={form} action={action} onSubmit={(event) => {
      if (hasScript && force.current?.value !== "1") { event.preventDefault(); dialog.current?.showModal(); cancel.current?.focus(); }
    }} className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} /><input ref={force} type="hidden" name="force" defaultValue="0" />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold text-ink">{copy.provider}<select name="provider" value={provider} className={input} onChange={(event) => { const next = available.find((p) => p.name === event.target.value)!; setProvider(next.name); setModel(next.defaultModel); }}>{available.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}</select></label>
        <label className="text-sm font-semibold text-ink">{copy.model}<input name="model" value={model} onChange={(e) => setModel(e.target.value)} className={input} required maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._:\-]{0,99}" /></label>
        <label className="text-sm font-semibold text-ink">{copy.effort}<select name="effort" className={input} defaultValue={options.defaultEffort}>{options.efforts.map((effort) => <option key={effort}>{effort}</option>)}</select></label>
      </div>
      {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
      <div><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.running : hasScript ? copy.regenerate : copy.generate}</Button></div>
    </form>
    <dialog ref={dialog} aria-labelledby="regenerate-title" className="m-auto w-full max-w-md rounded-3xl bg-white p-6 backdrop:bg-ink/40">
      <h2 id="regenerate-title" className="font-display text-2xl font-bold text-ink">{copy.confirmTitle}</h2><p className="mt-4 text-base text-ink-soft">{copy.confirmBody}</p>
      <div className="mt-6 flex flex-wrap gap-3"><button ref={cancel} type="button" autoFocus onClick={() => dialog.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink">{copy.cancel}</button>
        <Button tone="blue" disabled={pending} onClick={() => { if (force.current) force.current.value = "1"; form.current?.requestSubmit(); if (force.current) force.current.value = "0"; dialog.current?.close(); }}>{copy.confirm}</Button></div>
    </dialog>
  </div>;
}
