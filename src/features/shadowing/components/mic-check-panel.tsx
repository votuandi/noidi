"use client";
import { AudioLines, Check, CircleCheck, Mic, Speaker, Volume1 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { StateNotice } from "@/features/admin/components/state-notice";
import { shadowingCopy as copy } from "@/content/shadowing";
import type { MicCheckResult } from "../mic-check";
import type { MicPhase } from "../use-mic-check";
const labelIcons = { good: CircleCheck, noisy: AudioLines, quiet: Volume1, speaker: Speaker };
const labelColors = { good: "text-good", noisy: "text-warn", quiet: "text-warn", speaker: "text-bad" };
const userDriven: MicPhase[] = ["requesting", "noise", "voice", "beep"];
export function MicCheckPanel({ phase, result, level, onStart }: { phase: MicPhase; result: MicCheckResult | null; level: number; onStart: () => void }) {
  const reduced = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(phase);
  // Nút bấm biến mất khi đổi pha: đưa focus về tiêu đề panel thay vì để rơi về body (phím tắt của player sẽ nhận phím).
  // Chỉ khi pha đổi do người dùng bấm, không cướp focus lúc khôi phục kết quả khi tải trang.
  useEffect(() => {
    if (previous.current !== phase && (userDriven.includes(phase) || userDriven.includes(previous.current))) heading.current?.focus();
    previous.current = phase;
  }, [phase]);
  const announcement = phase === "requesting" ? copy.requesting : phase === "noise" ? copy.noise : phase === "voice" ? `${copy.voice} ${copy.sentence}` : phase === "beep" ? copy.beep : phase === "done" && result ? `${copy.labels[result.label]}. ${result.issues.length ? result.issues.map(issue => copy.issues[issue].title).join(" ") : copy.goodText}` : "";
  const button = (label: string, outline = false) => <Button tone={outline ? "outlineInk" : "blue"} onClick={onStart} className="w-full sm:w-auto">{label}</Button>;
  const activeStep = ["noise", "voice", "beep"].indexOf(phase);
  const Icon = result ? labelIcons[result.label] : CircleCheck;
  return <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5">
    <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
    <h3 ref={heading} tabIndex={-1} className="flex items-center gap-2 text-lg font-semibold text-ink"><Mic aria-hidden className="size-5 text-azure" />{copy.panelTitle}</h3>
    {phase === "idle" ? <><p className="text-base text-ink-soft">{copy.intro}</p><p className="text-sm text-ink-soft">{copy.tip}</p><div>{button(copy.start)}</div></> : null}
    {phase === "requesting" ? <p className="text-base text-ink">{copy.requesting}</p> : null}
    {activeStep >= 0 ? <>
      <ol className="flex flex-col gap-2 text-sm">{copy.steps.map((step, i) => <li key={step} aria-current={i === activeStep ? "step" : undefined} className={`flex items-center gap-2 ${i === activeStep ? "font-semibold text-ink" : "text-ink-soft"}`}>{i < activeStep ? <Check aria-hidden className="size-4 text-good" /> : null}{step}</li>)}</ol>
      <p className="text-base text-ink">{phase === "noise" ? copy.noise : phase === "voice" ? copy.voice : copy.beep}</p>
      {phase === "voice" ? <p lang="en" className="text-lg font-semibold text-ink">{copy.sentence}</p> : null}
      {phase !== "beep" ? <div role="meter" aria-label={copy.meter} aria-valuemin={0} aria-valuemax={100} aria-valuenow={level} className="h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-azure transition-[width] duration-75 motion-reduce:transition-none" style={{ width: `${level}%` }} /></div> : null}
    </> : null}
    {phase === "done" && result ? <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col gap-4">
      <div className="flex items-center gap-2"><Icon aria-hidden className={`size-6 ${labelColors[result.label]}`} /><p className="font-display text-xl font-bold text-ink">{copy.labels[result.label]}</p></div>
      <p className="text-sm text-ink-soft">{copy.metrics(result.snrDb, result.noiseDb)}</p>
      {result.issues.length > 0 ? <ul className="flex flex-col gap-3">{result.issues.map(issue => <li key={issue}><p className="font-semibold text-ink">{copy.issues[issue].title}</p><p className="text-sm text-ink-soft">{copy.issues[issue].help}</p></li>)}</ul> : <p className="text-base text-ink">{copy.goodText}</p>}
      <div>{button(copy.recheck, true)}</div><p className="text-sm text-ink-soft">{copy.remembered}</p>
    </motion.div> : null}
    {phase === "stale" ? <StateNotice tone="info" action={button(copy.recheck)}>{copy.stale}</StateNotice> : null}
    {phase === "denied" ? <StateNotice tone="error" action={button(copy.retry)}><p>{copy.denied}</p><p className="mt-3 font-semibold">{copy.deniedHow}</p><ul className="mt-2 flex flex-col gap-3 text-sm">{copy.guides.map(guide => <li key={guide.browser}><strong>{guide.browser}</strong> — {guide.steps}</li>)}</ul></StateNotice> : null}
    {phase === "no-device" || phase === "error" || phase === "unavailable" ? <StateNotice tone="error" action={phase === "unavailable" ? undefined : button(copy.retry)}>{phase === "no-device" ? copy.noDevice : phase === "error" ? copy.error : copy.unavailable}</StateNotice> : null}
  </div>;
}
