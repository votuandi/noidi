"use client";

import { useActionState } from "react";
import { saveReview } from "@/app/admin/lessons/system/actions";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { CHECKLIST_KEYS, LICENSES, SOURCES, type ReviewActionState, type ReviewItems } from "../review";

const copy = adminCopy.review;
const selectClass = "mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-3 text-base md:max-w-sm";

export function ReviewForm({ lessonId, version, slug, review, source, license, revision }: {
  lessonId: string; version: number; slug: string; review: ReviewItems | null; source: string | null; license: string | null; revision: string;
}) {
  const [state, action, pending] = useActionState<ReviewActionState, FormData>(saveReview, { status: "idle" });
  return <div className="flex flex-col gap-6">
    {/* Reset saved defaults without discarding the action's success message. */}
    <form key={revision} action={action} className="flex flex-col gap-6">
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="slug" value={slug} />
      <fieldset disabled={pending}>
        <legend className="sr-only">{copy.checklistLabel}</legend>
        {CHECKLIST_KEYS.map((key) => <label key={key} className="flex min-h-11 items-center gap-3 text-base text-ink">
          <input type="checkbox" name={key} defaultChecked={review?.[key] ?? false} className="size-5 shrink-0 accent-azure" />{copy.checklist[key]}
        </label>)}
      </fieldset>
      <label className="flex flex-col text-sm font-semibold text-ink">{copy.source}
        <select name="source" defaultValue={source ?? ""} disabled={pending} className={selectClass}>
          <option value="">{copy.unselected}</option>
          {SOURCES.map((value) => <option key={value} value={value}>{copy.sources[value]}</option>)}
        </select>
      </label>
      <label className="flex flex-col text-sm font-semibold text-ink">{copy.license}
        <select name="license" defaultValue={license ?? ""} disabled={pending} className={selectClass}>
          <option value="">{copy.unselected}</option>
          {LICENSES.map((value) => <option key={value} value={value}>{copy.licenses[value]}</option>)}
        </select>
      </label>
      <div><Button tone="blue" type="submit" disabled={pending}>{pending ? copy.saving : copy.save}</Button></div>
    </form>
    {state.status === "saved" ? <p role="status" className="text-sm text-good">{copy.saved}</p> : null}
    {state.status === "error" ? <p role="alert" className="text-sm text-bad">{state.error}</p> : null}
  </div>;
}
