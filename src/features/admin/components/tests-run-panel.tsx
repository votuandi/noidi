"use client";

import { useActionState, useRef, useState } from "react";
import { startTests } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ActionState, PipelineOptions, TestsRunEntry } from "../pipeline/types";
import { StateNotice } from "./state-notice";

const copy = adminCopy.testsTab;
const pipeline = adminCopy.pipeline;
const input = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";
type PanelProps = { slug: string; hasTests: boolean; options: PipelineOptions; latest: TestsRunEntry | null; manualCount: number };

function RetryRun({ slug, latest }: { slug: string; latest: TestsRunEntry }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(startTests, { status: "idle" });
  return <div className="flex flex-col gap-3"><StateNotice tone="error" action={latest.retryable || latest.result === "interrupted" ? <form action={action}>
    <input type="hidden" name="slug" value={slug} /><input type="hidden" name="provider" value={latest.provider} /><input type="hidden" name="model" value={latest.model} /><input type="hidden" name="effort" value={latest.effort} /><input type="hidden" name="part" value={latest.part ?? ""} /><input type="hidden" name="overwrite" value={latest.overwriteManual ? "1" : "0"} />
    <Button tone="outlineInk" type="submit" disabled={pending}>{pending ? copy.running : pipeline.retry}</Button>
  </form> : undefined}>{latest.message ?? pipeline.results[latest.result]}</StateNotice>{state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}</div>;
}

export function TestsRunPanel({ slug, hasTests, options, latest, manualCount }: PanelProps) {
  const available = options.providers.filter((p) => p.hasKey);
  const preferred = available.find((p) => p.name === options.defaultProvider) ?? available[0];
  const [provider, setProvider] = useState(preferred?.name ?? "");
  const [model, setModel] = useState(preferred?.defaultModel ?? "");
  const [state, action, pending] = useActionState<ActionState, FormData>(startTests, { status: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirmed = useRef(false);
  const [overwrite, setOverwrite] = useState(false);
  if (!available.length) return <StateNotice tone="error">{pipeline.noKeys}</StateNotice>;
  return <div className="flex flex-col gap-6">
    {latest && latest.result !== "ok" ? <RetryRun slug={slug} latest={latest} /> : null}
    <form ref={form} action={action} onSubmit={(event) => {
      if (hasTests && !confirmed.current) { event.preventDefault(); dialog.current?.showModal(); cancel.current?.focus(); }
    }} className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="part" value="" /><input type="hidden" name="overwrite" value={overwrite ? "1" : "0"} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold text-ink">{pipeline.provider}<select name="provider" value={provider} className={input} onChange={(event) => { const next = available.find((p) => p.name === event.target.value)!; setProvider(next.name); setModel(next.defaultModel); }}>{available.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}</select></label>
        <label className="text-sm font-semibold text-ink">{pipeline.model}<input name="model" value={model} onChange={(e) => setModel(e.target.value)} className={input} required maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._:\-]{0,99}" /></label>
        <label className="text-sm font-semibold text-ink">{pipeline.effort}<select name="effort" className={input} defaultValue={options.defaultEffort}>{options.efforts.map((effort) => <option key={effort}>{effort}</option>)}</select></label>
      </div>
      {hasTests && manualCount > 0 ? <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} className="size-5 accent-azure" />{copy.overwrite(manualCount)}</label> : null}
      {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
      <div><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.running : hasTests ? copy.regenerate : copy.generate}</Button></div>
    </form>
    <dialog ref={dialog} aria-labelledby="tests-regenerate-title" className="m-auto w-full max-w-md rounded-3xl bg-white p-6 backdrop:bg-ink/40">
      <h2 id="tests-regenerate-title" className="font-display text-2xl font-bold text-ink">{copy.confirmTitle}</h2><p className="mt-4 text-base text-ink-soft">{overwrite ? copy.confirmOverwrite : copy.confirmKeep}</p>
      <div className="mt-6 flex flex-wrap gap-3"><button ref={cancel} type="button" autoFocus onClick={() => dialog.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink">{copy.cancel}</button>
        <Button tone="blue" disabled={pending} onClick={() => { confirmed.current = true; form.current?.requestSubmit(); confirmed.current = false; dialog.current?.close(); }}>{copy.confirm}</Button></div>
    </dialog>
  </div>;
}
