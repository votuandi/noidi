"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, Eye, RotateCcw, Square, Volume2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import {
  createShuffleMap,
  type McqGradeResponse,
  type McqPublicQuestion,
  type McqResultItem,
} from "../mcq";
import { PracticeAudioBar } from "./practice-audio-bar";

export type McqTestProps = {
  questions: McqPublicQuestion[];
  audioUrl: string | null;
  durationMs: number;
  mode: "learner" | "preview";
  onSubmit: (answers: Record<string, number>, practiceMode: boolean) => Promise<McqGradeResponse>;
};

const DEFAULT_ORDER: [number, number, number, number] = [0, 1, 2, 3];

export function McqTest({ questions, audioUrl, durationMs, mode, onSubmit }: McqTestProps) {
  const reduced = useReducedMotion() ?? false;
  const clipAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const { playing, error: clipError, play, stop } = useClipPlayer(clipAudioRef);

  const [attemptKey, setAttemptKey] = useState(0);
  const [orderMap, setOrderMap] = useState<Record<string, [number, number, number, number]>>({});
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [practiceMode, setPracticeMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [result, setResult] = useState<McqGradeResponse | null>(null);
  const [lastPlayedId, setLastPlayedId] = useState<string | null>(null);

  const questionKey = useMemo(() => questions.map((q) => q.id).join(","), [questions]);

  useEffect(() => {
    const ids = questionKey ? questionKey.split(",").map((id) => ({ id })) : [];
    const shuffled = createShuffleMap(ids);
    const raf = requestAnimationFrame(() => {
      setOrderMap(shuffled);
    });
    return () => cancelAnimationFrame(raf);
  }, [questionKey, attemptKey]);

  useEffect(() => {
    if (result) {
      resultHeadingRef.current?.focus();
    }
  }, [result]);

  const resultById = useMemo(() => {
    const map = new Map<string, McqResultItem>();
    if (result) {
      for (const item of result.results) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [result]);

  const answeredCount = useMemo(
    () => questions.reduce((count, q) => (selected[q.id] !== undefined ? count + 1 : count), 0),
    [questions, selected],
  );
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  const submitAnswers = async () => {
    if (!allAnswered || submitting) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      const payloadAnswers: Record<string, number> = {};
      for (const q of questions) {
        payloadAnswers[q.id] = selected[q.id];
      }
      const graded = await onSubmit(payloadAnswers, practiceMode);
      stop();
      setPracticeMode(false);
      setResult(graded);
    } catch {
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    stop();
    setSelected({});
    setResult(null);
    setSubmitError(false);
    setLastPlayedId(null);
    setAttemptKey((prev) => prev + 1);
  };

  const handlePlayEvidence = (item: McqResultItem) => {
    setLastPlayedId(item.id);
    play(item.id, { startMs: item.startMs, endMs: item.endMs });
  };

  const motionTransition = reduced
    ? { duration: 0.2 }
    : { type: "spring" as const, bounce: 0, duration: 0.35 };

  return (
    <section className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8">
      <audio ref={clipAudioRef} src={audioUrl ?? undefined} preload="metadata" className="hidden" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink focus:outline-none">
            {testsCopy.mcqTitle}
          </h2>
          <p className="text-sm text-ink-soft">{testsCopy.mcqGuide}</p>
        </div>

        {mode === "preview" ? (
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-sun/40 px-4 py-1.5 text-sm font-semibold text-ink">
            <Eye aria-hidden className="size-4 shrink-0" />
            {testsCopy.previewBanner}
          </span>
        ) : null}
      </div>

      {questions.length === 0 ? (
        <StateNotice>{testsCopy.empty}</StateNotice>
      ) : (
        <>
          {!result && audioUrl ? (
            <div className="flex flex-col gap-3">
              <label className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-2 text-sm font-semibold text-ink border border-ink/10">
                <input
                  type="checkbox"
                  checked={practiceMode}
                  onChange={(e) => setPracticeMode(e.target.checked)}
                  className="size-5 accent-azure"
                />
                <span className="flex flex-col">
                  <span>{testsCopy.practiceLabel}</span>
                  <span className="text-xs font-normal text-ink-soft">{testsCopy.practiceHint}</span>
                </span>
              </label>

              {practiceMode ? (
                <motion.div
                  initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={motionTransition}
                >
                  <PracticeAudioBar audioUrl={audioUrl} durationMs={durationMs} active={practiceMode && !result} />
                </motion.div>
              ) : null}
            </div>
          ) : null}

          {result ? (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={motionTransition}
              className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-col gap-1">
                <h3
                  ref={resultHeadingRef}
                  tabIndex={-1}
                  className="text-sm font-semibold text-ink-soft focus:outline-none"
                >
                  {testsCopy.resultHeading}
                </h3>
                <p className="font-display text-2xl font-extrabold text-ink">
                  {testsCopy.resultSummary(result.correctCount, result.totalCount, result.score)}
                </p>
              </div>
              <Button tone="outlineInk" onClick={handleRetake} className="w-full sm:w-auto">
                <RotateCcw aria-hidden className="size-4" />
                {testsCopy.retake}
              </Button>
            </motion.div>
          ) : null}

          <div className="flex flex-col gap-6">
            {questions.map((q, index) => {
              const order = orderMap[q.id] ?? DEFAULT_ORDER;
              const itemResult = resultById.get(q.id);
              const isPlaying = playing === q.id;
              const canPlayEvidence = Boolean(
                audioUrl && itemResult && itemResult.endMs > itemResult.startMs,
              );

              return (
                <fieldset
                  key={q.id}
                  className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5"
                >
                  <legend className="sr-only">
                    {testsCopy.questionCounter(index + 1, questions.length)} · {testsCopy.kinds[q.kind]}: {q.question}
                  </legend>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-soft">
                      {testsCopy.questionCounter(index + 1, questions.length)} · {testsCopy.kinds[q.kind]}
                    </span>
                    {itemResult ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          itemResult.correct
                            ? "bg-good/10 text-good"
                            : "bg-bad/10 text-bad"
                        }`}
                      >
                        {itemResult.correct ? (
                          <>
                            <CheckCircle2 aria-hidden className="size-4" />
                            {testsCopy.correctBadge}
                          </>
                        ) : (
                          <>
                            <XCircle aria-hidden className="size-4" />
                            {testsCopy.wrongBadge}
                          </>
                        )}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-base font-semibold text-ink">{q.question}</p>

                  <div className="flex flex-col gap-3">
                    {order.map((optIdx) => {
                      const optText = q.options[optIdx];
                      const isChosen = selected[q.id] === optIdx;

                      if (!itemResult) {
                        return (
                          <label
                            key={optIdx}
                            className="block cursor-pointer"
                          >
                            <input
                              type="radio"
                              name={q.id}
                              value={optIdx}
                              checked={isChosen}
                              disabled={submitting}
                              onChange={() =>
                                setSelected((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className="peer sr-only"
                            />
                            <span
                              className={`flex min-h-11 items-center gap-3 rounded-2xl border px-4 py-3 text-base text-ink transition-transform duration-100 active:scale-[0.99] motion-reduce:transform-none peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-tangerine ${
                                isChosen
                                  ? "border-azure bg-mist/40 ring-2 ring-azure"
                                  : "border-ink/15 bg-white hover:bg-mist/30"
                              }`}
                            >
                              <span
                                aria-hidden
                                className={`size-4 shrink-0 rounded-full border-2 ${
                                  isChosen ? "border-azure bg-azure" : "border-ink/30"
                                }`}
                              />
                              <span className="min-w-0 flex-1">{optText}</span>
                            </span>
                          </label>
                        );
                      }

                      const isAnswer = itemResult.answer === optIdx;
                      const isUserSelected = itemResult.selected === optIdx;
                      const optionTone = isAnswer
                        ? "border-good bg-good/10 text-good"
                        : isUserSelected
                          ? "border-bad bg-bad/10 text-bad"
                          : "border-ink/10 bg-white text-ink-soft";

                      return (
                        <div
                          key={optIdx}
                          className={`flex min-h-11 flex-col gap-2 rounded-2xl border px-4 py-3 text-base sm:flex-row sm:items-center sm:justify-between ${optionTone}`}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-3">
                            {isAnswer ? (
                              <CheckCircle2 aria-hidden className="size-5 shrink-0" />
                            ) : isUserSelected ? (
                              <XCircle aria-hidden className="size-5 shrink-0" />
                            ) : (
                              <span aria-hidden className="size-5 shrink-0" />
                            )}
                            <span className="min-w-0 flex-1 text-ink">{optText}</span>
                          </span>
                          {isAnswer || isUserSelected ? (
                            <span className="flex shrink-0 flex-wrap items-center gap-1.5 pl-8 text-xs font-semibold sm:pl-0">
                              {isAnswer ? <span>{testsCopy.correctOptionTag}</span> : null}
                              {isUserSelected ? <span>{testsCopy.yourChoiceTag}</span> : null}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {itemResult ? (
                    <div className="flex flex-col gap-4 border-t border-ink/10 pt-4">
                      {itemResult.explanation ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-semibold text-ink-soft">
                            {testsCopy.explanationLabel}
                          </span>
                          <p className="text-sm leading-relaxed text-ink">{itemResult.explanation}</p>
                        </div>
                      ) : null}

                      <div className="flex flex-col gap-2 rounded-2xl bg-mist/60 p-4">
                        <span className="text-xs font-semibold text-ink-soft">
                          {testsCopy.evidenceLabel}
                        </span>
                        {itemResult.evidenceText ? (
                          <p lang="en" className="text-base font-medium text-ink">
                            &ldquo;{itemResult.evidenceText}&rdquo;
                          </p>
                        ) : null}
                        {itemResult.evidenceVi ? (
                          <p className="text-sm text-ink-soft">{itemResult.evidenceVi}</p>
                        ) : null}

                        <div className="mt-1 flex flex-col gap-1.5">
                          {canPlayEvidence ? (
                            <button
                              type="button"
                              aria-pressed={isPlaying}
                              onClick={() => handlePlayEvidence(itemResult)}
                              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-sun/40"
                            >
                              {isPlaying ? (
                                <>
                                  <Square aria-hidden className="size-4" />
                                  {testsCopy.stopEvidence}
                                </>
                              ) : (
                                <>
                                  <Volume2 aria-hidden className="size-4" />
                                  {testsCopy.replayEvidence}
                                </>
                              )}
                            </button>
                          ) : (
                            <p className="text-xs text-ink-soft">{testsCopy.noAudioNotice}</p>
                          )}

                          {clipError && lastPlayedId === itemResult.id ? (
                            <p role="alert" className="text-xs text-bad">
                              {testsCopy.audioError}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </fieldset>
              );
            })}

            {!result ? (
              <div className="flex flex-col gap-4">
                {submitError ? (
                  <StateNotice
                    tone="error"
                    action={
                      <Button tone="outlineInk" onClick={() => void submitAnswers()}>
                        {testsCopy.retry}
                      </Button>
                    }
                  >
                    {testsCopy.submitError}
                  </StateNotice>
                ) : null}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-ink-soft">
                    {testsCopy.answeredCount(answeredCount, questions.length)}
                  </p>
                  <Button
                    tone="blue"
                    type="button"
                    disabled={!allAnswered || submitting}
                    onClick={() => void submitAnswers()}
                    className="w-full sm:w-auto"
                  >
                    {submitting ? testsCopy.submitting : testsCopy.submit}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
