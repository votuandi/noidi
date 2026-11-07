"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Play } from "lucide-react";
import { previewVoice, startAudio } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ActionState, AudioLock, AudioRunEntry, VoiceOptions } from "../pipeline/types";
import { RunPoller } from "./run-poller";
import { StateNotice } from "./state-notice";

const copy = adminCopy.audioTab;
const input = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";
type Speaker = { id: string; name: string; accent: string };
type Settings = Pick<AudioLock, "provider" | "voices" | "ratePct" | "turnPauseMs">;

export function RunningAudio({ run, label }: { run: AudioLock; label: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(run.startedAt)) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [run.startedAt]);
  return <div role="status" className="flex gap-3 rounded-2xl border border-azure/30 bg-mist p-5">
    <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-azure motion-reduce:animate-none" />
    <div><p className="font-semibold">{copy.running}</p><p className="text-sm text-ink-soft">{label}{adminCopy.separator}nghỉ {run.turnPauseMs} ms{adminCopy.separator}tốc độ {copy.rateOption(run.ratePct)}{adminCopy.separator}<span aria-live="off">{adminCopy.pipeline.elapsed(Math.floor(elapsed / 60), String(elapsed % 60).padStart(2, "0"))}</span></p><p className="mt-1.5 text-sm text-ink-soft">{adminCopy.pipeline.canLeave}</p></div><RunPoller />
  </div>;
}

function AudioHidden({ slug, settings, force }: { slug: string; settings: Settings; force: boolean }) {
  return <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="provider" value={settings.provider} />
    <input type="hidden" name="turnPauseMs" value={settings.turnPauseMs} /><input type="hidden" name="ratePct" value={settings.ratePct} />
    <input type="hidden" name="force" value={force ? "1" : "0"} />
    {Object.entries(settings.voices).map(([id, voice]) => <span key={id}><input type="hidden" name="speakerIds" value={id} /><input type="hidden" name={`voice:${id}`} value={voice} /></span>)}</>;
}

function RetryAudio({ slug, latest, hasAudio }: { slug: string; latest: AudioRunEntry; hasAudio: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(startAudio, { status: "idle" });
  return <div className="flex flex-col gap-3"><StateNotice tone="error" action={latest.retryable || latest.result === "interrupted" ? <form action={action}>
    <AudioHidden slug={slug} settings={latest} force={hasAudio} />
    <Button tone="outlineInk" type="submit" disabled={pending}>{pending ? copy.running : adminCopy.pipeline.retry}</Button>
  </form> : undefined}>{latest.message ?? adminCopy.pipeline.results[latest.result]}</StateNotice>{state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}</div>;
}

function VoiceRow({ slug, speaker, options, provider, voice, ratePct, onVoice }: {
  slug: string; speaker: Speaker; options: VoiceOptions["voices"][string]; provider: string; voice: string; ratePct: number; onVoice: (voice: string) => void;
}) {
  const [pending, transition] = useTransition();
  const [preview, setPreview] = useState<{ key: string; url?: string; error?: string } | null>(null);
  const key = `${provider}|${voice}|${ratePct}`;
  const visible = preview?.key === key ? preview : null;
  const accents: Record<string, string> = adminCopy.briefForm.accents;
  return <fieldset className="min-w-0 rounded-2xl border border-ink/10 p-5">
    <legend className="px-1 text-sm font-semibold text-ink">{copy.speaker(speaker.name, accents[speaker.accent] ?? speaker.accent)}</legend>
    <input type="hidden" name="speakerIds" value={speaker.id} />
    <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
      <label className="min-w-0 text-sm font-semibold text-ink">{copy.voice}<select name={`voice:${speaker.id}`} className={input} value={voice} onChange={(e) => onVoice(e.target.value)} disabled={!options.length} required>
        {options.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
      </select></label>
      <Button tone="outlineInk" type="button" aria-label={copy.previewLabel(speaker.name)} disabled={pending || !voice} onClick={() => transition(async () => {
        const result = await previewVoice({ slug, speaker: speaker.id, voice, provider, ratePct });
        setPreview(result.ok ? { key, url: result.url } : { key, error: result.error });
      })}><Play aria-hidden className="size-4" />{pending ? copy.previewing : copy.preview}</Button>
    </div>
    {!options.length ? <StateNotice tone="error">{copy.noVoices(speaker.accent)}</StateNotice> : null}
    {visible?.url ? <audio controls autoPlay src={visible.url} className="mt-3 w-full" /> : null}
    {visible?.error ? <div className="mt-3"><StateNotice tone="error">{visible.error}</StateNotice></div> : null}
  </fieldset>;
}

export function AudioRunPanel({ slug, options, speakers, current, hasAudio, latest }: {
  slug: string; options: VoiceOptions; speakers: Speaker[]; current: Settings | null; hasAudio: boolean; latest: AudioRunEntry | null;
}) {
  const available = options.providers.filter((p) => p.hasKey);
  const [provider, setProvider] = useState(current?.provider && available.some((p) => p.name === current.provider) ? current.provider :
    (available.find((p) => p.name === options.defaultProvider) ?? available[0])?.name ?? "");
  const [voices, setVoices] = useState<Record<string, string>>(() => {
    const chosen: Record<string, string> = {};
    for (const s of speakers) {
      const catalog = options.voices[s.accent] ?? [];
      chosen[s.id] = current?.voices[s.id] ?? (catalog.find((v) => !Object.values(chosen).includes(v.id)) ?? catalog[0])?.id ?? "";
    }
    return chosen;
  });
  const [rate, setRate] = useState(current?.ratePct ?? options.defaults.ratePct);
  const [state, action, pending] = useActionState<ActionState, FormData>(startAudio, { status: "idle" });
  const dialog = useRef<HTMLDialogElement>(null), form = useRef<HTMLFormElement>(null), cancel = useRef<HTMLButtonElement>(null), force = useRef<HTMLInputElement>(null);
  if (!available.length) return <StateNotice tone="error">{copy.noKeys}</StateNotice>;
  const missingVoice = !speakers.length || speakers.some((s) => !(options.voices[s.accent] ?? []).some((v) => v.id === voices[s.id]));
  return <section className="flex flex-col gap-6"><h2 className="font-display text-2xl font-bold text-ink">{copy.create}</h2>
    {latest && latest.result !== "ok" ? <RetryAudio slug={slug} latest={latest} hasAudio={hasAudio} /> : null}
    <form ref={form} action={action} className="flex flex-col gap-4" onSubmit={(event) => {
      if (hasAudio && force.current?.value !== "1") { event.preventDefault(); dialog.current?.showModal(); cancel.current?.focus(); }
    }}>
      <input type="hidden" name="slug" value={slug} /><input ref={force} type="hidden" name="force" defaultValue="0" />
      <label className="text-sm font-semibold text-ink">{copy.provider}<select name="provider" className={input} value={provider} onChange={(e) => setProvider(e.target.value)}>{available.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}</select></label>
      {speakers.map((s) => <VoiceRow key={s.id} slug={slug} speaker={s} options={options.voices[s.accent] ?? []} provider={provider} voice={voices[s.id] ?? ""} ratePct={rate}
        onVoice={(voice) => setVoices((previous) => ({ ...previous, [s.id]: voice }))} />)}
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-ink">{copy.pause}<input type="number" name="turnPauseMs" required min={options.defaults.pauseRange[0]} max={options.defaults.pauseRange[1]} step={50} defaultValue={current?.turnPauseMs ?? options.defaults.turnPauseMs} className={input} /></label>
        <label className="text-sm font-semibold text-ink">{copy.rate}<select name="ratePct" value={rate} onChange={(e) => setRate(Number(e.target.value))} className={input}>{options.defaults.rates.map((r) => <option key={r} value={r}>{copy.rateOption(r)}</option>)}</select></label></div>
      {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
      <div><Button tone="blue" type="submit" disabled={pending || missingVoice}>{pending ? copy.running : hasAudio ? copy.regenerate : copy.generate}</Button></div>
    </form>
    <dialog ref={dialog} aria-labelledby="regenerate-audio-title" className="m-auto w-full max-w-md rounded-3xl bg-white p-6 backdrop:bg-ink/40">
      <h2 id="regenerate-audio-title" className="font-display text-2xl font-bold text-ink">{copy.confirmTitle}</h2><p className="mt-4 text-base text-ink-soft">{copy.confirmBody}</p>
      <div className="mt-6 flex flex-wrap gap-3"><button ref={cancel} autoFocus type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink">{copy.cancel}</button>
        <Button tone="blue" disabled={pending} onClick={() => { if (force.current) force.current.value = "1"; form.current?.requestSubmit(); if (force.current) force.current.value = "0"; dialog.current?.close(); }}>{copy.confirm}</Button></div>
    </dialog>
  </section>;
}
