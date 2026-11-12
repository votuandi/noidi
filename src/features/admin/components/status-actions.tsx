"use client";

import { useActionState, useRef } from "react";
import { CircleAlert } from "lucide-react";
import { archiveLesson, publishLesson } from "@/app/admin/lessons/system/actions";
import { Button } from "@/components/ui/button";
import { buttonBase, buttonTones } from "@/components/ui/button-tones";
import { adminCopy } from "@/content/admin";
import type { LessonStatus, ReviewActionState } from "../review";

const copy = adminCopy.review;
export function StatusActions({ lessonId, version, slug, status, blockers, publishedVersion }: {
  lessonId: string; version: number; slug: string; status: LessonStatus; blockers: string[]; publishedVersion: number | null;
}) {
  const [publishState, publishAction, publishing] = useActionState<ReviewActionState, FormData>(publishLesson, { status: "idle" });
  const [archiveState, archiveAction, archiving] = useActionState<ReviewActionState, FormData>(archiveLesson, { status: "idle" });
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  const archiveBlock = <>
    <div><Button tone="outlineInk" disabled={archiving} onClick={() => { dialog.current?.showModal(); cancel.current?.focus(); }}>{archiving ? copy.archiving : copy.archive}</Button></div>
    {archiveState.status === "error" ? <p role="alert" className="text-sm text-bad">{archiveState.error}</p> : null}
    <dialog ref={dialog} aria-labelledby="archive-title" className="m-auto w-full max-w-md rounded-3xl bg-white p-6 backdrop:bg-ink/40">
      <h2 id="archive-title" className="font-display text-2xl font-bold text-ink">{copy.archiveTitle}</h2>
      <p className="mt-4 text-base text-ink-soft">{copy.archiveBody}</p>
      <form action={archiveAction} onSubmit={() => dialog.current?.close()} className="mt-6 flex flex-wrap gap-3">
        <input type="hidden" name="lessonId" value={lessonId} /><input type="hidden" name="slug" value={slug} />
        <button ref={cancel} type="button" autoFocus onClick={() => dialog.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-ink/20 px-5 font-semibold text-ink">{copy.cancel}</button>
        <Button tone="ink" type="submit" disabled={archiving}>{archiving ? copy.archiving : copy.archive}</Button>
      </form>
    </dialog>
  </>;
  const publishBlock = <>
    {blockers.length ? <ul id="publish-blockers" className="flex flex-col gap-2 text-sm text-bad">
      {blockers.map((blocker) => <li key={blocker} className="flex items-start gap-2"><CircleAlert aria-hidden className="size-4 shrink-0" />{blocker}</li>)}
    </ul> : null}
    <form action={publishAction}>
      <input type="hidden" name="lessonId" value={lessonId} /><input type="hidden" name="version" value={version} /><input type="hidden" name="slug" value={slug} />
      <button type="submit" disabled={publishing || blockers.length > 0} aria-describedby={blockers.length ? "publish-blockers" : undefined}
        className={`${buttonBase} ${buttonTones.blue} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0`}>{publishing ? copy.publishing : copy.publish}</button>
    </form>
    {publishState.status === "error" ? <p role="alert" className="text-sm text-bad">{publishState.error}</p> : null}
  </>;
  const pendingNew = status === "published" && publishedVersion !== null && version > publishedVersion;
  if (status === "published" && !pendingNew) return <div className="flex flex-col gap-4">{archiveBlock}</div>;
  return <div className="flex flex-col gap-4">{publishBlock}{pendingNew ? archiveBlock : null}</div>;
}
