"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vocabCopy as copy } from "@/content/vocab";
import { VocabStep, type VocabStepData } from "./vocab-step";

export function LessonSteps({ vocab, mode, initialStep, children }: { vocab: VocabStepData | null; mode: "learner" | "preview"; initialStep: "vocab" | "listen"; children: ReactNode }) {
  const hasVocab = vocab !== null && vocab.cards.length > 0;
  const [step, setStep] = useState(initialStep);
  const [savedTerms, setSavedTerms] = useState(() => vocab?.savedTerms ?? []);
  function rememberSaved(term: string, enabled: boolean) {
    setSavedTerms(current => enabled ? [...new Set([...current, term])] : current.filter(value => value !== term));
  }
  const activeStep = hasVocab ? step : "listen";
  const region = useRef<HTMLDivElement>(null);
  const previousStep = useRef(activeStep);
  useEffect(() => {
    if (previousStep.current === activeStep) return;
    previousStep.current = activeStep;
    if (activeStep === "vocab") region.current?.querySelector<HTMLElement>("h2")?.focus();
    else region.current?.querySelector<HTMLElement>('[aria-label="' + copy.listenRegion + '"]')?.focus();
  }, [activeStep]);
  return <div ref={region}>
    {activeStep === "vocab" && vocab ? <VocabStep data={{ ...vocab, savedTerms }} mode={mode} onDone={() => setStep("listen")} onSavedChange={rememberSaved} /> : <div tabIndex={-1} aria-label={copy.listenRegion} className="flex flex-col gap-6 outline-none">
      {hasVocab ? <Button tone="mist" className="w-full sm:w-auto sm:self-start" onClick={() => setStep("vocab")}><BookOpen className="size-5" aria-hidden />{copy.review}</Button> : null}
      {children}
    </div>}
  </div>;
}
