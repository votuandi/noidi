"use client";

import { useActionState } from "react";
import { approveAnnotations } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy, formatAdminDate } from "@/content/admin";
import type { AnnotationState, AnnotationView } from "../annotation-state";
import type { ActionState } from "../pipeline/types";
import { CaptionsBadge } from "./script-badge";
import { StateNotice } from "./state-notice";

const copy = adminCopy.captionsTab;
type Props = { slug: string; state: AnnotationState; view: Pick<AnnotationView, "approval"> };
export function CaptionsApprovalReadOnly({ slug, state, view }: Props) {
  return <div className="flex flex-col gap-3"><div><CaptionsBadge state={state} /></div>
    {state === "stale" ? <StateNotice>{copy.stale}</StateNotice> : null}
    <p className="text-sm text-ink-soft">{state === "approved" && view.approval ? copy.approvedBy(view.approval.by, formatAdminDate(view.approval.at)) : <code>{copy.cliHint(slug)}</code>}</p>
  </div>;
}
export function CaptionsApprovePanel({ slug, state: annotationState, view }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(approveAnnotations, { status: "idle" });
  if (annotationState === "approved") return <CaptionsApprovalReadOnly slug={slug} state={annotationState} view={view} />;
  if (annotationState === "stale") return <StateNotice>{copy.stale}</StateNotice>;
  if (annotationState !== "draft" && annotationState !== "modified") return null;
  return <form action={action} className="flex max-w-2xl flex-col gap-4"><input type="hidden" name="slug" value={slug} /><div><CaptionsBadge state={annotationState} /></div>
    {annotationState === "modified" ? <StateNotice>{copy.modified}</StateNotice> : null}
    <fieldset className="flex flex-col gap-2"><legend className="mb-2 font-semibold text-ink">{copy.checklist}</legend>{copy.checks.map((check, i) => <label key={check} className="flex min-h-11 items-center gap-3"><input type="checkbox" name={`check${i}`} value="1" required className="size-5 shrink-0 accent-azure" />{check}</label>)}</fieldset>
    {state.error ? <StateNotice tone="error">{state.error}{state.issues?.length ? <ul>{state.issues.map((issue, i) => <li key={i}>{issue.message}</li>)}</ul> : null}</StateNotice> : null}
    <div><Button tone="orange" type="submit" disabled={pending}>{pending ? copy.approving : copy.approve}</Button></div>
  </form>;
}
