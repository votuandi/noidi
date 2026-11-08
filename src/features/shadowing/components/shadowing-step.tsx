"use client";
import { Lock } from "lucide-react";
import { shadowingCopy as copy } from "@/content/shadowing";
import { SHADOW_MODES, modeAvailability } from "../mic-check";
import { useMicCheck } from "../use-mic-check";
import { MicCheckPanel } from "./mic-check-panel";
export function ShadowingStep() {
  const { phase, result, level, start } = useMicCheck();
  const availability = modeAvailability(phase === "done" ? result : null);
  const locked = SHADOW_MODES.some(mode => availability[mode].locked);
  return <section aria-labelledby="shadowing-heading" className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8">
    <h2 id="shadowing-heading" className="font-display text-2xl font-bold text-ink">{copy.heading}</h2>
    <MicCheckPanel phase={phase} result={result} level={level} onStart={start} />
    <h3 className="text-lg font-semibold text-ink">{copy.modesTitle}</h3>
    {locked ? <p className="text-sm text-ink-soft">{copy.lockedNote}</p> : null}
    <ul className="grid gap-3 sm:grid-cols-2">{SHADOW_MODES.map(mode => <li key={mode} className="flex flex-col gap-2 rounded-2xl border border-ink/10 bg-white p-4">
      <p className="font-semibold text-ink">{copy.modes[mode].title}</p><p className="text-sm text-ink-soft">{copy.modes[mode].description}</p>
      <span className={`inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-xs font-semibold ${availability[mode].locked ? "bg-bad/10 text-ink" : "bg-mist text-ink"}`}>{availability[mode].locked ? <Lock aria-hidden className="size-3.5 text-bad" /> : null}{availability[mode].locked ? copy.locked : copy.soon}</span>
    </li>)}</ul>
  </section>;
}
