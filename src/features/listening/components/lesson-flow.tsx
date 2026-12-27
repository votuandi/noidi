"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { listeningCopy as copy } from "@/content/listening";
import { testsCopy } from "@/content/tests";
import type { PlayerLesson } from "@/features/player/controls";
import { Headphones } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { commuteCopy } from "@/content/commute";
import { ShadowingStep } from "@/features/shadowing/components/shadowing-step";
import { VocabStep, type VocabStepData } from "@/features/vocab/components/vocab-step";
import { useVocabSave } from "@/features/vocab/use-vocab-save";
import { TestStep } from "@/features/tests/components/test-step";
import { SummarySubmitError } from "@/features/tests/components/summary-test";
import {
  gradeDictation,
  type DictationGradeResponse,
  type DictationPublicItem,
  type DictationSegment,
  type StoredDictationAnswers,
} from "@/features/tests/dictation";
import {
  gradeGaps,
  type GapFullItem,
  type GapGradeResponse,
  type GapPublicItem,
  type GapSegment,
  type StoredGapAnswers,
} from "@/features/tests/gaps";
import {
  gradeMcq,
  type McqFullQuestion,
  type McqGradeResponse,
  type McqPublicQuestion,
  type StoredMcqAnswers,
} from "@/features/tests/mcq";
import {
  aggregateListeningErrors,
  compareWithRecentLessons,
  computeWeightedListeningScore,
  emptyListeningResultPayload,
  extractMissedSentences,
  hydrateMissedSentences,
  summarizeAttemptHistory,
  type ListeningPartKey,
  type ListeningResultPayload,
  type ListeningResultSnapshot,
} from "@/features/tests/results";
import type {
  SummaryFull,
  SummaryGradeResponse,
  SummaryLang,
  SummaryPublic,
} from "@/features/tests/summary";
import { track } from "@/lib/analytics/track";
import { createActiveTimer } from "@/lib/analytics/active-timer";
import type { CefrLevel, SpeechColorThresholds } from "@/lib/scoring/thresholds";
import type { RetentionDays } from "@/lib/privacy/retention";
import type { SavedRecordingPair, ShadowFullHistory } from "@/lib/scoring/types";
import type { SessionSource } from "@/features/today/stats";
import {
  currentPass,
  initialView,
  shouldRecordLessonSession,
  type LessonStepId,
  type ListenProgress,
  type MainIdeaQuestion,
  type PassNumber,
  type SelfRating,
} from "../passes";
import { StepBar } from "./step-bar";
import { ListenPassView } from "./listen-pass-view";
import { SoonStep } from "./soon-step";

type PreviewDraft = {
  mcq: { score: number; stored: StoredMcqAnswers } | null;
  gap: { score: number; stored: StoredGapAnswers } | null;
  dictation: { score: number; stored: StoredDictationAnswers } | null;
  summary: { score: number } | null;
};

function emptyPreviewDraft(): PreviewDraft {
  return { mcq: null, gap: null, dictation: null, summary: null };
}

export function LessonFlow({
  mode,
  lesson,
  version,
  vocab,
  progress: initialProgress,
  hasProgress,
  wantsVocab,
  wantsShadowing = false,
  sessionSource,
  positionMs,
  mainIdea,
  previewAnswer = null,
  mcq,
  previewMcq,
  gaps,
  previewGaps,
  dictation,
  summary = null,
  summaryRemainingToday,
  previewSummary = null,
  firstRating: initialRating,
  initialListeningResult,
  shadowSegmentIds = [],
  shadowPassages = null,
  learnerLevel = null,
  speechThresholds,
  initialPreviousScores,
  initialSavedRecordings,
  hasPassedShadowText = false,
  shadowBlindRequirePass = true,
  recordingRetentionDays = 30,
  needsRecordingConsent = false,
  shadowFullHistory = null,
  shadowing,
  pass2Player,
}: {
  mode: "learner" | "preview";
  lesson: PlayerLesson;
  version: number | null;
  vocab: VocabStepData | null;
  progress: ListenProgress;
  hasProgress: boolean;
  wantsVocab: boolean;
  wantsShadowing?: boolean;
  sessionSource?: SessionSource;
  positionMs: number;
  mainIdea: MainIdeaQuestion | null;
  previewAnswer?: number | null;
  mcq: McqPublicQuestion[];
  previewMcq?: McqFullQuestion[];
  gaps: GapPublicItem[];
  previewGaps?: GapFullItem[];
  dictation: DictationPublicItem[];
  summary?: SummaryPublic | null;
  summaryRemainingToday?: number;
  previewSummary?: SummaryFull | null;
  firstRating: number | null;
  initialListeningResult?: ListeningResultPayload;
  shadowSegmentIds?: string[];
  shadowPassages?: string[][] | null;
  learnerLevel?: CefrLevel | null;
  speechThresholds?: SpeechColorThresholds;
  initialPreviousScores?: Record<string, number>;
  initialSavedRecordings?: Record<string, SavedRecordingPair>;
  hasPassedShadowText?: boolean;
  shadowBlindRequirePass?: boolean;
  recordingRetentionDays?: RetentionDays;
  needsRecordingConsent?: boolean;
  shadowFullHistory?: ShadowFullHistory | null;
  shadowing?: ReactNode;
  pass2Player?: ReactNode;
}) {
  const hasVocab = vocab !== null && vocab.cards.length > 0;
  const [progress, setProgress] = useState(initialProgress);
  const [view, setView] = useState<LessonStepId>(() => {
    const v = initialView(initialProgress, { hasProgress, wantsVocab, wantsShadowing });
    return v === "vocab" && !hasVocab
      ? initialProgress.step === "test"
        ? "test"
        : `listen-${currentPass(initialProgress) ?? 1}`
      : v;
  });
  const sessionRecordedRef = useRef(false);
  useEffect(() => {
    if (!shouldRecordLessonSession(mode, sessionRecordedRef.current)) return;
    sessionRecordedRef.current = true;
    void fetch("/api/lesson-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: lesson.slug,
        source: sessionSource ?? "other",
      }),
    }).catch(() => {});
  }, [lesson.slug, mode, sessionSource]);
  const [firstRating, setFirstRating] = useState(initialRating);
  // Giữ ở đây vì ShadowingStep unmount khi người học đổi bước.
  const [consentSaved, setConsentSaved] = useState(false);
  const [resumable, setResumable] = useState(true);
  const [listeningResult, setListeningResult] = useState<ListeningResultPayload>(
    () => initialListeningResult ?? emptyListeningResultPayload(),
  );
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  const previewDraftRef = useRef<PreviewDraft>(emptyPreviewDraft());
  const previewHistoryRef = useRef<ListeningResultSnapshot[]>([]);
  const region = useRef<HTMLDivElement>(null);
  const previous = useRef(view);
  const timer = useRef<ReturnType<typeof createActiveTimer> | null>(null);
  const reduced = useReducedMotion();
  const saveState = useVocabSave(vocab, mode);

  useEffect(() => {
    timer.current = createActiveTimer();
    return () => {
      timer.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (previous.current !== view) {
      previous.current = view;
      region.current?.querySelector<HTMLElement>("h2")?.focus();
    }
  }, [view]);

  function markPartPending(part: ListeningPartKey) {
    setFinalizeError(null);
    setListeningResult((prev) =>
      prev.pendingParts.includes(part)
        ? prev
        : { ...prev, pendingParts: [...prev.pendingParts, part] },
    );
  }

  function goCurrent() {
    setView(progress.step === "test" ? "test" : `listen-${currentPass(progress) ?? 1}`);
  }

  async function complete(data: {
    pass: PassNumber;
    captionsUsed: boolean;
    answer: number | null;
    rating: SelfRating | null;
  }) {
    if (mode === "learner") {
      const response = await fetch("/api/listen-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", slug: lesson.slug, version, ...data }),
      });
      if (response.status !== 204 && response.status !== 409) throw new Error("save failed");
      if (response.status === 204) {
        try {
          sessionStorage.removeItem(`noidi.listen.captions.${lesson.slug}.${data.pass}`);
        } catch {
          /* Storage may be unavailable. */
        }
        if (version !== null) {
          track("listen_pass_completed", {
            lesson_slug: lesson.slug,
            lesson_version: version,
            pass: data.pass,
          });
          if (data.pass === 3) {
            track("step_completed", {
              lesson_slug: lesson.slug,
              lesson_version: version,
              step: "listen",
              active_ms: timer.current?.stop() ?? 0,
            });
            timer.current = createActiveTimer();
          }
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
      const response = await fetch("/api/listen-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "skip-to-test", slug: lesson.slug, version }),
      });
      if (response.status !== 204 && response.status !== 409) throw new Error("save failed");
    }
    setProgress((p) => ({ ...p, step: "test" }));
    setView("test");
  }

  async function submitMcq(
    answers: Record<string, number>,
    practiceMode: boolean,
  ): Promise<McqGradeResponse> {
    if (mode === "preview") {
      const graded = gradeMcq(previewMcq ?? [], answers, lesson.segments);
      previewDraftRef.current.mcq = {
        score: graded.score,
        stored: {
          version: version ?? 1,
          practiceMode,
          items: graded.results.map((r) => ({
            id: r.id,
            selected: r.selected,
            correct: r.correct,
            segmentId: r.segmentId,
          })),
        },
      };
      markPartPending("mcq");
      return graded;
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "mcq", slug: lesson.slug, version, practiceMode, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as McqGradeResponse;
    markPartPending("mcq");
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
      const graded = gradeGaps(previewGaps ?? [], answers);
      previewDraftRef.current.gap = {
        score: graded.score,
        stored: {
          version: version ?? 1,
          byGroup: graded.byGroup,
          items: graded.results.map((r) => ({
            id: r.id,
            segmentId: r.segmentId,
            kind: r.kind,
            group: r.group,
            input: r.input,
            status: r.status,
          })),
        },
      };
      markPartPending("gap");
      return graded;
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "gap", slug: lesson.slug, version, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as GapGradeResponse;
    markPartPending("gap");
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
        words:
          s.words.length > 0
            ? s.words.map((w) => w.t)
            : s.text.trim().split(/\s+/).filter(Boolean),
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
      const graded = gradeDictation(dictation, dictationSegments, answers);
      previewDraftRef.current.dictation = {
        score: graded.score,
        stored: {
          version: version ?? 1,
          byKind: graded.byKind,
          items: graded.results.map((r) => ({
            id: r.id,
            segmentId: r.segmentId,
            input: r.input,
            score: r.score,
            correctCount: r.correctCount,
            totalRefWords: r.totalRefWords,
            totalInputWords: r.totalInputWords,
            errors: r.errors.map((e) => ({
              kind: e.kind,
              expected: e.expected,
              actual: e.actual,
              refIndex: e.refIndex,
              startMs: e.startMs,
              endMs: e.endMs,
            })),
          })),
        },
      };
      markPartPending("dictation");
      return graded;
    }
    const response = await fetch("/api/test-attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "dictation", slug: lesson.slug, version, answers }),
    });
    if (!response.ok) throw new Error("submit failed");
    const graded = (await response.json()) as DictationGradeResponse;
    markPartPending("dictation");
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
    if (mode === "preview") {
      previewDraftRef.current.summary = { score: graded.score };
    }
    markPartPending("summary");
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

  async function finalizeResult(): Promise<boolean> {
    if (isFinalizing) return false;
    setFinalizeError(null);

    if (mode === "preview") {
      const draft = previewDraftRef.current;
      const scores = {
        mcq: draft.mcq ? draft.mcq.score : null,
        gap: draft.gap ? draft.gap.score : null,
        dictation: draft.dictation ? draft.dictation.score : null,
        summary: draft.summary ? draft.summary.score : null,
      };
      const overallScore = computeWeightedListeningScore(scores);
      if (overallScore === null) {
        return listeningResult.latest !== null;
      }
      const errorStats = aggregateListeningErrors({
        gap: draft.gap?.stored ?? null,
        dictation: draft.dictation?.stored ?? null,
      });
      const missedDetails = extractMissedSentences({
        mcq: draft.mcq?.stored ?? null,
        gap: draft.gap?.stored ?? null,
        dictation: draft.dictation?.stored ?? null,
        validSegmentIds: lesson.segments.map((s) => s.id),
        limit: 5,
      });
      const attemptNo = previewHistoryRef.current.length + 1;
      const snapshot: ListeningResultSnapshot = {
        id: `preview-${attemptNo}`,
        attemptNo,
        createdAt: new Date().toISOString(),
        scores,
        overallScore,
        errorStats,
        missedSegmentIds: missedDetails.map((d) => d.segmentId),
        missedDetails,
      };
      previewHistoryRef.current = [...previewHistoryRef.current, snapshot];
      previewDraftRef.current = emptyPreviewDraft();

      const history = summarizeAttemptHistory(previewHistoryRef.current);
      const comparison = compareWithRecentLessons(snapshot.errorStats, []);
      const missedSentences = hydrateMissedSentences(snapshot.missedDetails, lesson.segments);
      setListeningResult({
        latest: history.latest,
        first: history.first,
        best: history.best,
        totalAttempts: history.totalAttempts,
        recentLessonCount: comparison.recentLessonCount,
        recentComparison: comparison.items,
        missedSentences,
        pendingParts: [],
      });
      return true;
    }

    setIsFinalizing(true);
    try {
      const prevTotal = listeningResult.totalAttempts;
      const response = await fetch("/api/listening-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: lesson.slug, version: version ?? 1 }),
      });
      if (!response.ok) {
        let message: string = testsCopy.result.finalizeError;
        try {
          const errBody = (await response.json()) as { message?: unknown };
          if (typeof errBody.message === "string" && errBody.message.trim()) {
            message = errBody.message;
          }
        } catch {
          /* Ignore non-JSON error body. */
        }
        setFinalizeError(message);
        return false;
      }
      const data = (await response.json()) as ListeningResultPayload;
      setListeningResult(data);
      if (version !== null && prevTotal === 0 && data.totalAttempts === 1) {
        track("step_completed", {
          lesson_slug: lesson.slug,
          lesson_version: version,
          step: "test",
          active_ms: timer.current?.stop() ?? 0,
        });
      }
      return true;
    } catch {
      setFinalizeError(testsCopy.result.finalizeError);
      return false;
    } finally {
      setIsFinalizing(false);
    }
  }

  function handleRetakeAll() {
    setFinalizeError(null);
    if (mode === "preview") {
      previewDraftRef.current = emptyPreviewDraft();
    }
    setListeningResult((prev) => ({ ...prev, pendingParts: [] }));
  }

  const pass = view.startsWith("listen-") ? (Number(view.slice(-1)) as PassNumber) : null;

  return (
    <div className="flex flex-col gap-6">
      <StepBar progress={progress} mode={mode} view={view} onView={setView} />
      {mode === "preview" ? <p className="text-sm text-ink-soft">{copy.preview}</p> : null}
      <motion.div
        ref={region}
        key={view}
        initial={{ opacity: 0, y: reduced ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.4 }}
      >
        {view === "vocab" ? (
          hasVocab && vocab ? (
            <VocabStep data={vocab} mode={mode} onDone={goCurrent} saveState={saveState} />
          ) : (
            <section>
              <h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink">
                {copy.steps.vocab}
              </h2>
            </section>
          )
        ) : pass ? (
          <ListenPassView
            key={view}
            pass={pass}
            mode={mode}
            lesson={lesson}
            version={version}
            initialMs={resumable && pass === currentPass(initialProgress) ? positionMs : 0}
            current={pass === currentPass(progress)}
            firstRating={firstRating}
            mainIdea={mainIdea}
            previewAnswer={previewAnswer}
            player={pass === 2 ? pass2Player : undefined}
            vocabCards={vocab?.cards}
            saveState={saveState}
            onComplete={complete}
            onSkip={skip}
            onBack={goCurrent}
          />
        ) : view === "shadowing" ? (
          <div className="space-y-6">
            {shadowing ?? (
              <ShadowingStep
                lesson={lesson}
                version={version}
                mode={mode}
                prioritySegments={listeningResult.missedSentences}
                shadowSegmentIds={shadowSegmentIds}
                shadowPassages={shadowPassages}
                audioUrl={lesson.audioUrl}
                learnerLevel={learnerLevel}
                speechThresholds={speechThresholds}
                initialPreviousScores={initialPreviousScores}
                initialSavedRecordings={initialSavedRecordings}
                initialHasPassedShadowText={hasPassedShadowText}
                shadowBlindRequirePass={shadowBlindRequirePass}
                recordingRetentionDays={recordingRetentionDays}
                needsRecordingConsent={needsRecordingConsent && !consentSaved}
                onRecordingConsentSaved={() => setConsentSaved(true)}
                initialShadowFullHistory={shadowFullHistory}
              />
            )}
            {mode === "learner" ? (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ink/10 pt-4">
                <ButtonLink tone="outlineInk" href="/commute">
                  <Headphones className="size-4" aria-hidden />
                  {commuteCopy.entryButton}
                </ButtonLink>
              </div>
            ) : null}
          </div>
        ) : view === "test" ? (
          <TestStep
            questions={mcq}
            gaps={gaps}
            segments={gapSegments}
            dictation={dictation}
            dictationSegments={dictationSegments}
            summary={summary}
            summaryRemainingToday={summaryRemainingToday}
            audioUrl={lesson.audioUrl}
            durationMs={lesson.durationMs}
            mode={mode}
            listeningResult={listeningResult}
            isFinalizing={isFinalizing}
            finalizeError={finalizeError}
            onSubmitMcq={submitMcq}
            onSubmitGaps={submitGaps}
            onSubmitDictation={submitDictation}
            onSubmitSummary={submitSummary}
            onFinalizeResult={finalizeResult}
            onGoShadowing={() => setView("shadowing")}
            onRetakeAll={handleRetakeAll}
          />
        ) : (
          <div className="space-y-6">
            <SoonStep step="summary" />
            {mode === "learner" ? (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ink/10 pt-4">
                <ButtonLink tone="outlineInk" href="/commute">
                  <Headphones className="size-4" aria-hidden />
                  {commuteCopy.entryButton}
                </ButtonLink>
              </div>
            ) : null}
          </div>
        )}
      </motion.div>
    </div>
  );
}
