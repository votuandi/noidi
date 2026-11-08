import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { adminCopy } from "@/content/admin";
import type { ScriptState } from "../content-dir";
import type { AnnotationState } from "../annotation-state";
import type { AudioState } from "../audio-state";

export function LessonSteps({ slug, current, scriptState, audioState, captionsState }: { slug: string; current: "brief" | "script" | "audio" | "captions"; scriptState: ScriptState | "missing" | "invalid"; audioState: AudioState; captionsState: AnnotationState }) {
  const copy = adminCopy.steps;
  const base = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap";
  return <nav aria-label={copy.label}><ol className="flex gap-2 overflow-x-auto pb-1">
    {(["brief", "script", "audio", "captions"] as const).map((step) => <li key={step} className="shrink-0"><Link href={`/admin/lessons/${slug}${step === "brief" ? "" : `/${step}`}`} aria-current={current === step ? "page" : undefined} className={`${base} ${current === step ? "bg-ink text-white" : "bg-mist text-ink hover:bg-azure/10"}`}>
      {(step === "script" && scriptState === "approved") || (step === "audio" && audioState === "approved") || (step === "captions" && captionsState === "approved") ? <CircleCheck aria-hidden className="size-4 text-good" /> : null}{copy[step]}{(step === "script" && scriptState === "approved") || (step === "audio" && audioState === "approved") || (step === "captions" && captionsState === "approved") ? <span className="sr-only">{copy.approved}</span> : null}
    </Link></li>)}
    {(["test", "publish"] as const).map((step) => <li key={step} className="shrink-0"><span className={`${base} border border-dashed border-ink/15 text-ink-soft`}>{copy[step]}<span className="text-xs font-medium">{copy.soon}</span></span></li>)}
  </ol></nav>;
}
