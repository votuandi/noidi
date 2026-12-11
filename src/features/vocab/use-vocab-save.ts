"use client";
import { useCallback, useRef, useState } from "react";
import { track } from "@/lib/analytics/track";
import type { VocabSaveState, VocabStepData } from "./components/vocab-step";

export type ExtendedVocabSaveState = VocabSaveState & {
  markSaved(term: string, value: boolean): void;
};

export function useVocabSave(vocab: VocabStepData | null, mode: "learner" | "preview"): ExtendedVocabSaveState {
  const [saved, setSaved] = useState(() => new Set(vocab?.savedTerms ?? []));
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [saveErrors, setSaveErrors] = useState<Set<string>>(() => new Set());
  // Bộ khóa sống cùng controller, kể cả khi VocabStep bị unmount.
  const pending = useRef(new Set<string>());

  const markSaved = useCallback((term: string, value: boolean) => {
    setSaved((current) => {
      const next = new Set(current);
      if (value) next.add(term);
      else {
        next.delete(term);
        const lower = term.toLowerCase();
        for (const item of current) {
          if (item.toLowerCase() === lower) next.delete(item);
        }
      }
      return next;
    });
  }, []);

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
  return { saved, saving, errors: saveErrors, toggle: term => { void toggleSaved(term); }, markSaved };
}
