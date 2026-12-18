"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { listeningCopy as copy } from "@/content/listening";
import type { PlayerLesson } from "@/features/player/controls";
import { VocabStep, type VocabStepData } from "@/features/vocab/components/vocab-step";
import { useVocabSave } from "@/features/vocab/use-vocab-save";
import { TestStep } from "@/features/tests/components/test-step";
import { SummarySubmitError } from "@/features/tests/components/summary-test";
import {
  gradeDictation,
  type DictationGradeResponse,
  type DictationPublicItem,
  type DictationSegment,
} from "@/features/tests/dictation";
import { gradeGaps, type GapFullItem, type GapGradeResponse, type GapPublicItem, type GapSegment } from "@/features/tests/gaps";
import { gradeMcq, type McqFullQuestion, type McqGradeResponse, type McqPublicQuestion } from "@/features/tests/mcq";
import type {
  SummaryFull,
  SummaryGradeResponse,
  SummaryLang,
  SummaryPublic,
} from "@/features/tests/summary";
import { track } from "@/lib/analytics/track";
import { createActiveTimer } from "@/lib/analytics/active-timer";
import { currentPass, initialView, type LessonStepId, type ListenProgress, type MainIdeaQuestion, type PassNumber, type SelfRating } from "../passes";
import { StepBar } from "./step-bar";
import { ListenPassView } from "./listen-pass-view";
import { SoonStep } from "./soon-step";
export function LessonFlow({ mode, lesson, version, vocab, progress: initialProgress, hasProgress, wantsVocab, positionMs, mainIdea, previewAnswer = null, mcq, previewMcq, gaps, previewGaps, dictation, summary = null, summaryRemainingToday, previewSummary = null, firstRating: initialRating, shadowing, pass2Player }: {
  mode: "learner" | "preview"; lesson: PlayerLesson; version: number | null; vocab: VocabStepData | null; progress: ListenProgress; hasProgress: boolean; wantsVocab: boolean; positionMs: number; mainIdea: MainIdeaQuestion | null; previewAnswer?: number | null; mcq: McqPublicQuestion[]; previewMcq?: McqFullQuestion[]; gaps: GapPublicItem[]; previewGaps?: GapFullItem[]; dictation: DictationPublicItem[]; summary?: SummaryPublic | null; summaryRemainingToday?: number; previewSummary?: SummaryFull | null; firstRating: number | null; shadowing: ReactNode; pass2Player?: ReactNode;
}) {
  const hasVocab = vocab !== null && vocab.cards.length > 0;
  const [progress, setProgress] = useState(initialProgress);
  const [view, setView] = useState<LessonStepId>(() => { const v = initialView(initialProgress, { hasProgress, wantsVocab }); return v === "vocab" && !hasVocab ? initialProgress.step === "test" ? "test" : `listen-${currentPass(initialProgress) ?? 1}` : v; });
  const [firstRating, setFirstRating] = useState(initialRating);
  const [resumable, setResumable] = useState(true);
  const region = useRef<HTMLDivElement>(null), previous = useRef(view);
  const timer = useRef<ReturnType<typeof createActiveTimer> | null>(null);
  const reduced = useReducedMotion();
  const saveState = useVocabSave(vocab, mode);
  useEffect(() => { timer.current = createActiveTimer(); return () => { timer.current?.stop(); }; }, []);
  useEffect(() => { if (previous.current !== view) { previous.current = view; region.current?.querySelector<HTMLElement>("h2")?.focus(); } }, [view]);
  function goCurrent() { setView(progress.step === "test" ? "test" : `listen-${currentPass(progress) ?? 1}`); }
  async function complete(data: { pass: PassNumber; captionsUsed: boolean; answer: number | null; rating: SelfRating | null }) {
    if (mode === "learner") {
      const response = await fetch("/api/listen-pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "complete", slug: lesson.slug, version, ...data }) });
      if (response.status !== 204 && response.status !== 409) throw new Error("save failed");
      if (response.status === 204) {
        try { sessionStorage.removeItem(`noidi.listen.captions.${lesson.slug}.${data.pass}`); } catch { /* Storage may be unavailable. */ }
        if (version !== null) {
          track("listen_pass_completed", { lesson_slug: lesson.slug, lesson_version: version, pass: data.pass });
          if (data.pass === 3) track("step_completed", { lesson_slug: lesson.slug, lesson_version: version, step: "listen", active_ms: timer.current?.stop() ?? 0 });
        }
      }
    }
    if (data.pass === 1) setFirstRating(data.rating);
    setResumable(false);
    setProgress({ step: data.pass === 3 ? "test" : "listen", listenPasses: data.pass });
    setView(data.pass === 3 ? "test" : `listen-${(data.pass + 1) as PassNumber}`);
  }
  async function skip() {
    if (mode === "learner") {
      const response = await fetch("/api/listen-pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "skip-to-test", slug: lesson.slug, version }) });
      if (response.status !== 204 && response.status !== 409) throw new Error("save failed");
    }
    setProgress(p => ({ ...p, step: "test" })); setView("test");
  }
  async function submitMcq(answers: Record<string, number>, practiceMode: boolean): Promise<McqGradeResponse> {
    if (mode === "preview") {
      return Promise.resolve(gradeMcq(previewMcq ?? [], answers, lesson.segments));
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "mcq", slug: lesson.slug, version, practiceMode, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as McqGradeResponse;
    if (version !== null) {
      track("test_submitted", {
        lesson_slug: lesson.slug,
        lesson_version: version,
        type: "mcq",
        score: graded.score,
      });
    }
    return graded;
  }
  async function submitGaps(answers: Record<string, string>): Promise<GapGradeResponse> {
    if (mode === "preview") {
      return Promise.resolve(gradeGaps(previewGaps ?? [], answers));
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "gap", slug: lesson.slug, version, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as GapGradeResponse;
    if (version !== null) {
      track("test_submitted", {
        lesson_slug: lesson.slug,
        lesson_version: version,
        type: "gap",
        score: graded.score,
      });
    }
    return graded;
  }
  const gapSegments = useMemo<GapSegment[]>(
    () =>
      lesson.segments.map((s) => ({
        id: s.id,
        speaker: s.speakerLabel,
        text: s.text,
        words: s.words.length > 0 ? s.words.map((w) => w.t) : s.text.trim().split(/\s+/).filter(Boolean),
        startMs: s.startMs,
        endMs: s.endMs,
      })),
    [lesson.segments],
  );
  const dictationSegments = useMemo<DictationSegment[]>(
    () =>
      lesson.segments.map((s) => ({
        id: s.id,
        speaker: s.speakerLabel,
        text: s.text,
        startMs: s.startMs,
        endMs: s.endMs,
        words: s.words.map(({ t, s: start, e, weak }) => ({ t, s: start, e, weak })),
      })),
    [lesson.segments],
  );
  async function submitDictation(answers: Record<string, string>): Promise<DictationGradeResponse> {
    if (mode === "preview") {
      return Promise.resolve(gradeDictation(dictation, dictationSegments, answers));
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "dictation", slug: lesson.slug, version, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as DictationGradeResponse;
    if (version !== null) {
      track("test_submitted", {
        lesson_slug: lesson.slug,
        lesson_version: version,
        type: "dictation",
        score: graded.score,
      });
    }
    return graded;
  }
  async function submitSummary(lang: SummaryLang, text: string): Promise<SummaryGradeResponse> {
    const response =
      mode === "preview"
        ? await (async () => {
            if (!previewSummary) {
              throw new SummarySubmitError("Bài này chưa có đề tóm tắt.");
            }
            return fetch("/api/admin/summary-grade", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                lang,
                text,
                summary: previewSummary,
                transcript: lesson.segments.map((s) => s.text).join(" "),
              }),
            });
          })()
        : await fetch("/api/summary-grade", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slug: lesson.slug, version, lang, text }),
          });

    if (!response.ok) {
      let message = "Chưa nộp được bài. Kiểm tra mạng và thử lại.";
      let code: string | undefined;
      let remainingToday: number | undefined;
      try {
        const errBody = (await response.json()) as {
          message?: unknown;
          code?: unknown;
          remainingToday?: unknown;
        };
        if (typeof errBody.message === "string" && errBody.message.trim()) {
          message = errBody.message;
        }
        if (typeof errBody.code === "string") code = errBody.code;
        if (typeof errBody.remainingToday === "number") remainingToday = errBody.remainingToday;
      } catch {
        /* Ignore non-JSON error body. */
      }
      throw new SummarySubmitError(message, { code, remainingToday });
    }

    const graded = (await response.json()) as SummaryGradeResponse;
    if (mode === "learner" && version !== null) {
      track("test_submitted", {
        lesson_slug: lesson.slug,
        lesson_version: version,
        type: "summary",
        score: graded.score,
      });
    }
    return graded;
  }
  const pass = view.startsWith("listen-") ? Number(view.slice(-1)) as PassNumber : null;
  return <div className="flex flex-col gap-6"><StepBar progress={progress} mode={mode} view={view} onView={setView} />{mode === "preview" ? <p className="text-sm text-ink-soft">{copy.preview}</p> : null}<motion.div ref={region} key={view} initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.4 }}>
    {view === "vocab" ? hasVocab && vocab ? <VocabStep data={vocab} mode={mode} onDone={goCurrent} saveState={saveState} /> : <section><h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink">{copy.steps.vocab}</h2></section> : pass ? <ListenPassView key={view} pass={pass} mode={mode} lesson={lesson} version={version} initialMs={resumable && pass === currentPass(initialProgress) ? positionMs : 0} current={pass === currentPass(progress)} firstRating={firstRating} mainIdea={mainIdea} previewAnswer={previewAnswer} player={pass === 2 ? pass2Player : undefined} vocabCards={vocab?.cards} saveState={saveState} onComplete={complete} onSkip={skip} onBack={goCurrent} /> : view === "shadowing" ? shadowing : view === "test" ? <TestStep questions={mcq} gaps={gaps} segments={gapSegments} dictation={dictation} dictationSegments={dictationSegments} summary={summary} summaryRemainingToday={summaryRemainingToday} audioUrl={lesson.audioUrl} durationMs={lesson.durationMs} mode={mode} onSubmitMcq={submitMcq} onSubmitGaps={submitGaps} onSubmitDictation={submitDictation} onSubmitSummary={submitSummary} /> : <SoonStep step="summary" />}
  </motion.div></div>;
}
