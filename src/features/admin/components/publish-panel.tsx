"use client";

import { useActionState } from "react";
import { uploadDraft } from "@/app/admin/lessons/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import type { ActionState } from "../pipeline/types";
import { ButtonLink } from "./button-link";
import { StateNotice } from "./state-notice";

const copy = adminCopy.publishTab;
export function PublishPanel({ slug, disabled, enabled }: { slug: string; disabled: boolean; enabled: boolean }) {
  const [state, action, pending] = useActionState<ActionState & { version?: number }, FormData>(uploadDraft, { status: "idle" });
  return <div className="flex flex-col gap-4">
    {!enabled ? <StateNotice>{adminCopy.pipeline.localHint}</StateNotice> : null}
    <form action={action}><input type="hidden" name="slug" value={slug} />
      <Button tone="blue" type="submit" disabled={disabled || !enabled || pending}>{pending ? copy.uploading : copy.upload}</Button></form>
    {state.status === "saved" && state.version ? <StateNotice action={<ButtonLink tone="mist" href={`/admin/lessons/system/${slug}`}>{copy.openSystem}</ButtonLink>}>{copy.done(state.version)}</StateNotice> : null}
    {state.status === "error" && state.error ? <StateNotice tone="error">{state.error}</StateNotice> : null}
  </div>;
}
