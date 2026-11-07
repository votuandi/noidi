"use client";

import { useActionState } from "react";
import { approveAudio } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy, formatAdminDate } from "@/content/admin";
import type { AudioState, AudioView } from "../audio-state";
import type { ActionState } from "../pipeline/types";
import { AudioBadge } from "./script-badge";
import { StateNotice } from "./state-notice";

const copy = adminCopy.audioTab;
type Props = { slug: string; state: AudioState; audio: Pick<AudioView, "approval" | "warnings"> };

export function AudioApprovalReadOnly({ slug, state, audio }: Props) {
  return <div className="flex flex-col gap-3"><div><AudioBadge state={state} /></div>
    {state === "stale" ? <StateNotice>{copy.stale}</StateNotice> : null}
    <p className="text-sm text-ink-soft">{state === "approved" && audio.approval ? copy.approvedBy(audio.approval.by, formatAdminDate(audio.approval.at)) : <code className="rounded bg-mist px-1.5 text-sm">{copy.cliHint(slug)}</code>}</p>
  </div>;
}

export function AudioApprovePanel({ slug, state: audioState, audio }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(approveAudio, { status: "idle" });
  if (audioState === "approved") return <AudioApprovalReadOnly slug={slug} state={audioState} audio={audio} />;
  if (audioState === "stale") return <StateNotice>{copy.stale}</StateNotice>;
  if (audioState !== "draft" && audioState !== "modified") return null;
  return <form action={action} className="flex max-w-2xl flex-col gap-4"><input type="hidden" name="slug" value={slug} /><div><AudioBadge state={audioState} /></div>
    {audioState === "modified" ? <StateNotice>{copy.modified}</StateNotice> : null}
    <fieldset className="flex flex-col gap-2"><legend className="mb-2 font-semibold text-ink">{copy.checklist}</legend>{copy.checks.map((check, i) => <label key={check} className="flex min-h-11 items-center gap-3 text-base"><input type="checkbox" name={`check${i}`} value="1" required className="size-5 shrink-0 accent-azure" />{check}</label>)}</fieldset>
    {audio.warnings.length ? <label className="text-sm font-semibold text-ink">{copy.reason}<textarea name="reason" rows={3} required maxLength={300} className="mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-base text-ink" /></label> : null}
    {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
    <div><Button tone="orange" type="submit" disabled={pending}>{pending ? copy.approving : copy.approve}</Button></div>
  </form>;
}
