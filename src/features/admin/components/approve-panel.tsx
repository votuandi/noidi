"use client";

import { useActionState } from "react";
import { approveScript } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy, formatAdminDate } from "@/content/admin";
import type { ScriptState } from "../content-dir";
import type { ActionState, Report } from "../pipeline/types";
import { ScriptBadge } from "./script-badge";
import { StateNotice } from "./state-notice";

type ApprovalProps = { slug: string; scriptState: ScriptState; approval: { by: string; at: string } | null };
export function ApprovalReadOnly({ slug, scriptState, approval }: ApprovalProps) {
  return <div className="flex flex-col gap-3"><div><ScriptBadge state={scriptState} /></div><p className="text-sm text-ink-soft">{scriptState === "approved" && approval ? adminCopy.approvedBy(approval.by, formatAdminDate(approval.at)) : <>{scriptState === "modified" ? adminCopy.modifiedApproval : adminCopy.draftApproval}<code className="rounded bg-mist px-1.5 text-sm">{adminCopy.approveCommand(slug)}</code>{adminCopy.period}</>}</p></div>;
}
export function ApprovePanel({ slug, scriptState, approval, report }: ApprovalProps & { report: Report }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(approveScript, { status: "idle" });
  const copy = adminCopy.scriptTab;
  if (scriptState === "approved") return <ApprovalReadOnly slug={slug} scriptState={scriptState} approval={approval} />;
  return <form action={action} className="flex max-w-2xl flex-col gap-4"><input type="hidden" name="slug" value={slug} /><div><ScriptBadge state={scriptState} /></div>
    {report.errors ? <p className="text-sm text-ink-soft">{copy.blocked(report.errors)}</p> : null}
    {report.warnings ? <label className="text-sm font-semibold text-ink">{copy.reason}<textarea name="reason" rows={3} required maxLength={300} className="mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-base text-ink" /></label> : null}
    {state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
    <div><Button tone="orange" type="submit" disabled={pending || report.errors > 0}>{pending ? copy.approving : copy.approve}</Button></div>
  </form>;
}
