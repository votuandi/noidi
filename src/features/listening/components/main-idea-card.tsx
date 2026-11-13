"use client";
import { useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listeningCopy as copy } from "@/content/listening";
import type { MainIdeaQuestion } from "../passes";
export function MainIdeaCard({ question, check, onChecked }: { question: MainIdeaQuestion; check: (answer: number) => Promise<boolean>; onChecked: (answer: number) => void }) {
  const name = useId(); const reduced = useReducedMotion(); const pending = useRef(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false), [error, setError] = useState(false);
  async function select(answer: number) {
    if (pending.current || result !== null) return;
    pending.current = true; setSelected(answer); setChecking(true); setError(false);
    try { const correct = await check(answer); setResult(correct); onChecked(answer); }
    catch { setError(true); }
    finally { pending.current = false; setChecking(false); }
  }
  return <motion.div initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.4 }} className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-6"><h3 className="text-lg font-semibold text-ink">{copy.mainIdea.heading}</h3><fieldset disabled={checking || result !== null} className="flex flex-col gap-4"><legend lang="en" className="text-base text-ink">{question.question}</legend>{question.options.map((option, i) => <label key={i}><input name={name} type="radio" className="peer sr-only" checked={selected === i} onChange={() => { void select(i); }} /><span lang="en" className="flex min-h-11 items-center rounded-2xl border border-ink/10 bg-white p-4 text-base text-ink peer-checked:border-azure peer-checked:ring-2 peer-checked:ring-azure peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-tangerine">{option}</span></label>)}</fieldset>{result !== null ? <p role="status" className="flex items-center gap-2 text-ink">{result ? <CheckCircle2 aria-hidden className="size-5 text-good" /> : <XCircle aria-hidden className="size-5 text-bad" />}{result ? copy.mainIdea.correct : copy.mainIdea.wrong}</p> : null}{error ? <div role="alert" className="text-bad">{copy.mainIdea.checkError}<Button tone="mist" onClick={() => { if (selected !== null) void select(selected); }}>{copy.mainIdea.retry}</Button></div> : null}</motion.div>;
}
