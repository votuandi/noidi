"use client";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { Check, CircleDot, Lock } from "lucide-react";
import { listeningCopy as copy } from "@/content/listening";
import { stepStates, type LessonStepId, type ListenProgress } from "../passes";
export function StepBar({ progress, mode, view, onView }: { progress: ListenProgress; mode: "learner" | "preview"; view: LessonStepId; onView: (view: LessonStepId) => void }) {
  const nav = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const states = stepStates(progress, mode);
  useEffect(() => { nav.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" }); }, [view, reduced]);
  return <nav ref={nav} aria-label={copy.nav}><ol className="relative flex gap-2 overflow-x-auto rounded-3xl bg-mist p-2">{(Object.keys(copy.steps) as LessonStepId[]).map(id => {
    const { status, enabled } = states[id];
    const classes = `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${view === id ? "bg-ink text-white" : status === "done" ? "bg-white text-ink" : status === "current" ? "bg-white text-azure" : "text-ink-soft"}`;
    const content = <>{status === "done" ? <Check aria-hidden className="size-4 text-good" /> : status === "current" ? <CircleDot aria-hidden className="size-4" /> : status === "locked" ? <Lock aria-hidden className="size-4" /> : null}{copy.steps[id]}{status === "soon" ? <span className="rounded-full bg-sun/60 px-2 py-0.5 text-xs text-ink">{copy.soon}</span> : null}<span className="sr-only">{copy.sr[status]}</span></>;
    return <li key={id} className="shrink-0">{enabled ? <button type="button" aria-current={view === id ? "step" : undefined} className={`${classes} transition-transform duration-100 hover:bg-white/70 active:scale-95 motion-reduce:transform-none`} onClick={() => onView(id)}>{content}</button> : <span aria-disabled="true" className={classes}>{content}</span>}</li>;
  })}</ol></nav>;
}
