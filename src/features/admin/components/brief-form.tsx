"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { saveBrief } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ActionState, BriefInput } from "../pipeline/types";
import { StateNotice } from "./state-notice";

const copy = adminCopy.briefForm;
export const inputClass = "min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink";

function Field({ name, label, error, children }: { name: string; label: string; error?: string; children: ReactNode }) {
  return <div><label htmlFor={name} className="text-sm font-semibold text-ink">{label}</label><div className="mt-1.5">{children}</div>
    {error ? <p id={`${name}-error`} className="mt-1.5 flex gap-1.5 text-sm text-bad"><TriangleAlert className="size-4 shrink-0" aria-hidden />{error}</p> : null}
  </div>;
}

export function BriefForm({ mode, slug, initial, focusOptions, hasScript }: {
  mode: "create" | "update"; slug?: string; initial?: BriefInput;
  focusOptions: { id: string; description: string }[]; hasScript?: boolean;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveBrief, { status: "idle" });
  const [form, setForm] = useState<BriefInput["form"]>(initial?.form ?? "dialogue");
  const [dialogueCount, setDialogueCount] = useState(initial?.speakers.length === 3 ? 3 : 2);
  const count = form === "monologue" ? 1 : dialogueCount;
  const [values, setValues] = useState<Record<string, string | string[]>>(() => ({
    slug: slug ?? "", title: initial?.title ?? "", topic: initial?.topic ?? "", situation: initial?.situation ?? "",
    cefr: initial?.cefr ?? "B1", notes: initial?.notes ?? "", wpm: initial?.wpm?.toString() ?? "", focus: initial?.focus ?? [],
    ...Object.fromEntries(Array.from({ length: 3 }, (_, i) => [
      [`speakers.${i}.name`, initial?.speakers[i]?.name ?? ""], [`speakers.${i}.accent`, initial?.speakers[i]?.accent ?? "en-US"],
      [`speakers.${i}.role`, initial?.speakers[i]?.role ?? ""],
    ]).flat()),
  }));
  const errors = state.fieldErrors ?? {};
  const value = (name: string) => typeof values[name] === "string" ? values[name] as string : "";
  const update = (name: string, next: string | string[]) => setValues((old) => ({ ...old, [name]: next }));
  const attrs = (name: string) => ({ id: name, name, "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: `${inputClass} ${errors[name] ? "border-bad" : ""}` });
  function input(name: string, label: string, maxLength: number, required = false) {
    return <Field key={name} name={name} label={`${label}${required ? "*" : ""}`} error={errors[name]}>
      <input {...attrs(name)} maxLength={maxLength} required={required} value={value(name)} onChange={(e) => update(name, e.target.value)} />
    </Field>;
  }
  const known = new Set([...(mode === "create" ? ["slug"] : []), "title", "topic", "situation", "cefr", "form", "speakers", "focus", "wpm", "notes",
    ...Array.from({ length: count }, (_, i) => ["name", "accent", "role"].map((key) => `speakers.${i}.${key}`)).flat()]);
  return <form action={action} className="flex max-w-2xl flex-col gap-6">
    <input type="hidden" name="mode" value={mode} />
    {hasScript ? <StateNotice>{copy.hasScript}</StateNotice> : null}
    {mode === "create" ? input("slug", copy.slug, 80, true) : <div><p className="text-sm font-semibold text-ink">{copy.slug}</p><p className="mt-1.5 text-base text-ink">{slug}</p><input type="hidden" name="slug" value={slug} /></div>}
    {input("title", copy.title, 120, true)}{input("topic", copy.topic, 80, true)}
    <Field name="situation" label={`${copy.situation}*`} error={errors.situation}><textarea {...attrs("situation")} className={`${attrs("situation").className} py-3`} lang="en" rows={4} minLength={10} maxLength={1000} required value={value("situation")} onChange={(e) => update("situation", e.target.value)} /></Field>
    <div className="grid gap-4 sm:grid-cols-2">
      <fieldset aria-describedby={errors.cefr ? "cefr-error" : undefined}><legend className="text-sm font-semibold text-ink">{copy.cefr}*</legend><div className="flex gap-4">{["A2", "B1", "B2"].map((level) => <label key={level} className="inline-flex min-h-11 items-center gap-2"><input type="radio" name="cefr" value={level} checked={value("cefr") === level} onChange={() => update("cefr", level)} />{level}</label>)}</div>{errors.cefr ? <p id="cefr-error" className="text-sm text-bad">{errors.cefr}</p> : null}</fieldset>
      <fieldset aria-describedby={errors.form ? "form-error" : undefined}><legend className="text-sm font-semibold text-ink">{copy.form}*</legend><div className="flex gap-4">{(["dialogue", "monologue"] as const).map((kind) => <label key={kind} className="inline-flex min-h-11 items-center gap-2"><input type="radio" name="form" value={kind} checked={form === kind} onChange={() => setForm(kind)} />{copy[kind]}</label>)}</div>{errors.form ? <p id="form-error" className="text-sm text-bad">{errors.form}</p> : null}</fieldset>
    </div>
    {form === "dialogue" ? <Field name="speakerCount" label={copy.speakerCount} error={errors.speakers}><select {...attrs("speakerCount")} value={dialogueCount} onChange={(e) => setDialogueCount(Number(e.target.value))}><option value={2}>2</option><option value={3}>3</option></select></Field> : <input type="hidden" name="speakerCount" value="1" />}
    {Array.from({ length: count }, (_, i) => <fieldset key={i} className="rounded-2xl bg-mist p-5"><legend className="text-sm font-semibold text-ink">{copy.speaker(i + 1)}</legend><div className="grid gap-4 sm:grid-cols-3">
      {input(`speakers.${i}.name`, copy.name, 40, true)}
      <Field name={`speakers.${i}.accent`} label={`${copy.accent}*`} error={errors[`speakers.${i}.accent`]}><select {...attrs(`speakers.${i}.accent`)} value={value(`speakers.${i}.accent`)} onChange={(e) => update(`speakers.${i}.accent`, e.target.value)}>{Object.entries(copy.accents).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      {input(`speakers.${i}.role`, copy.role, 60)}
    </div></fieldset>)}
    <fieldset aria-describedby={errors.focus ? "focus-error" : undefined}><legend className="text-sm font-semibold text-ink">{copy.focus}*</legend>
      {focusOptions.map((focus) => <label key={focus.id} className="flex min-h-11 items-start gap-3 py-2"><input type="checkbox" className="mt-1.5" name="focus" value={focus.id} checked={Array.isArray(values.focus) && values.focus.includes(focus.id)} onChange={(e) => { const old = Array.isArray(values.focus) ? values.focus : []; update("focus", e.target.checked ? [...old, focus.id] : old.filter((id) => id !== focus.id)); }} /><span><span lang="en">{focus.id}</span>{" — "}<span lang="en" className="text-sm text-ink-soft">{focus.description}</span></span></label>)}
      {errors.focus ? <p id="focus-error" className="mt-1.5 flex gap-1.5 text-sm text-bad"><TriangleAlert className="size-4" aria-hidden />{errors.focus}</p> : null}
    </fieldset>
    <Field name="wpm" label={copy.wpm} error={errors.wpm}><input {...attrs("wpm")} type="number" min={90} max={200} value={value("wpm")} onChange={(e) => update("wpm", e.target.value)} /></Field>
    <Field name="notes" label={copy.notes} error={errors.notes}><textarea {...attrs("notes")} className={`${attrs("notes").className} py-3`} rows={3} maxLength={1000} value={value("notes")} onChange={(e) => update("notes", e.target.value)} /></Field>
    {state.status === "saved" ? <StateNotice>{copy.saved}</StateNotice> : null}
    {state.error && (!state.fieldErrors || Object.keys(errors).some((key) => !known.has(key))) ? <StateNotice tone="error">{state.error}</StateNotice> : null}
    <div className="flex flex-wrap items-center gap-4"><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.saving : mode === "create" ? copy.save : copy.update}</Button><Link className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink" href={mode === "create" ? "/admin/lessons" : `/admin/lessons/${slug}`}>{copy.cancel}</Link></div>
  </form>;
}
