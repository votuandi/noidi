"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { track } from "@/lib/analytics/track";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vocabCopy as copy } from "@/content/vocab";
import { VocabStep, type VocabStepData } from "./vocab-step";

export function LessonSteps({ vocab, mode, initialStep, children }: { vocab: VocabStepData | null; mode: "learner" | "preview"; initialStep: "vocab" | "listen"; children: ReactNode }) {
  const hasVocab = vocab !== null && vocab.cards.length > 0;
  const [step, setStep] = useState(initialStep);
  const [saved, setSaved] = useState(() => new Set(vocab?.savedTerms ?? []));
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [saveErrors, setSaveErrors] = useState<Set<string>>(() => new Set());
  // Bộ khóa sống cùng controller, kể cả khi VocabStep bị unmount.
  const pending = useRef(new Set<string>());
  async function toggleSaved(term: string) {
    if (!vocab || pending.current.has(term)) return;
    const enabled = !saved.has(term);
    const update = (terms: ReadonlySet<string>, value: boolean) => {
      const next = new Set(terms);
      if (value) next.add(term); else next.delete(term);
      return next;
    };
    setSaved(current => update(current, enabled));
    setSaveErrors(current => update(current, false));
    if (mode === "preview") return;
    pending.current.add(term);
    setSaving(current => update(current, true));
    try {
      const response = await fetch("/api/vocab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: vocab.slug, version: vocab.version, term, saved: enabled }) });
      if (!response.ok) throw new Error("save failed");
      if (enabled && vocab.version !== null) track("vocab_saved", { lesson_slug: vocab.slug, lesson_version: vocab.version, source: "pre_listen" });
    } catch {
      setSaved(current => update(current, !enabled));
      setSaveErrors(current => update(current, true));
    } finally {
      pending.current.delete(term);
      setSaving(current => update(current, false));
    }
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
    {activeStep === "vocab" && vocab ? <VocabStep data={vocab} mode={mode} onDone={() => setStep("listen")} saveState={{ saved, saving, errors: saveErrors, toggle: term => { void toggleSaved(term); } }} /> : <div tabIndex={-1} aria-label={copy.listenRegion} className="flex flex-col gap-6 outline-none">
      {hasVocab ? <Button tone="mist" className="w-full sm:w-auto sm:self-start" onClick={() => setStep("vocab")}><BookOpen className="size-5" aria-hidden />{copy.review}</Button> : null}
      {children}
    </div>}
  </div>;
}
