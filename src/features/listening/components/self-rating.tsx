"use client";
import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { listeningCopy as copy } from "@/content/listening";
import { SELF_RATINGS, type SelfRating as Rating } from "../passes";
export function SelfRating({ pass, value, previous, onChange }: { pass: 1 | 3; value: Rating | null; previous: number | null; onChange: (rating: Rating) => void }) {
  const name = useId(); const reduced = useReducedMotion();
  return <motion.div initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.4 }} className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-6"><fieldset className="flex flex-col gap-4"><legend className="text-lg font-semibold text-ink">{pass === 1 ? copy.rating.first : copy.rating.again}</legend>{pass === 3 && previous !== null ? <p className="text-sm text-ink-soft">{copy.rating.previous(previous)}</p> : null}<div className="grid grid-cols-5 gap-2">{SELF_RATINGS.map(r => <label key={r}><input type="radio" name={name} className="peer sr-only" checked={value === r} onChange={() => onChange(r)} /><span className="flex min-h-11 items-center justify-center rounded-full bg-white text-sm font-semibold text-ink tabular-nums peer-checked:bg-azure peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-tangerine">{copy.rating.label(r)}</span></label>)}</div></fieldset></motion.div>;
}
