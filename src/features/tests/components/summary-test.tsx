"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import {
  countSummaryWords,
  SUMMARY_DAILY_LIMIT,
  SUMMARY_MAX_CHARS,
  SUMMARY_MIN_WORDS,
  type KeyPointStatus,
  type SummaryGradeResponse,
  type SummaryLang,
  type SummaryPublic,
} from "../summary";

export class SummarySubmitError extends Error {
  readonly code?: string;
  readonly remainingToday?: number;

  constructor(message: string, opts?: { code?: string; remainingToday?: number }) {
    super(message);
    this.name = "SummarySubmitError";
    this.code = opts?.code;
    this.remainingToday = opts?.remainingToday;
  }
}

function StatusBadge({ status }: { status: KeyPointStatus }) {
  if (status === "full") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-good/10 px-2.5 py-1 text-xs font-semibold text-good">
        <CheckCircle2 className="size-3.5" aria-hidden />
        {testsCopy.summaryStatuses.full}
      </span>
    );
  }
  if (status === "partial") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn/10 px-2.5 py-1 text-xs font-semibold text-warn">
        <CircleDot className="size-3.5" aria-hidden />
        {testsCopy.summaryStatuses.partial}
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-bad/10 px-2.5 py-1 text-xs font-semibold text-bad">
      <XCircle className="size-3.5" aria-hidden />
      {testsCopy.summaryStatuses.missing}
    </span>
  );
}

export function SummaryTest({
  summary,
  remainingToday: initialRemaining,
  mode,
  onSubmit,
}: {
  summary: SummaryPublic | null;
  remainingToday?: number;
  mode: "learner" | "preview";
  onSubmit: (lang: SummaryLang, text: string) => Promise<SummaryGradeResponse>;
}) {
  const reduced = useReducedMotion();
  const textareaId = useId();
  const counterId = useId();
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [lang, setLang] = useState<SummaryLang>(summary?.lang ?? "en");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SummaryGradeResponse | null>(null);
  const [showSample, setShowSample] = useState(false);
  const [remainingToday, setRemainingToday] = useState<number | null>(
    mode === "learner" ? (initialRemaining ?? SUMMARY_DAILY_LIMIT) : null,
  );

  useEffect(() => {
    if (result) {
      resultHeadingRef.current?.focus();
    }
  }, [result]);

  if (!summary) {
    return <StateNotice>{testsCopy.summaryEmpty}</StateNotice>;
  }

  const wordCount = countSummaryWords(text);
  const isLimitReached = mode === "learner" && remainingToday === 0;

  async function handleSubmit() {
    setError(null);
    if (isLimitReached) {
      setError(testsCopy.summaryLimitReached);
      return;
    }
    if (wordCount < SUMMARY_MIN_WORDS) {
      setError(testsCopy.summaryTooShort);
      return;
    }

    setSubmitting(true);
    try {
      const graded = await onSubmit(lang, text.trim());
      setResult(graded);
      setShowSample(false);
      if (typeof graded.remainingToday === "number") {
        setRemainingToday(graded.remainingToday);
      }
    } catch (err) {
      if (err instanceof SummarySubmitError) {
        setError(err.message);
        if (typeof err.remainingToday === "number") {
          setRemainingToday(err.remainingToday);
        }
      } else {
        setError(testsCopy.submitError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleRewrite() {
    setResult(null);
    setShowSample(false);
    setError(null);
    textareaRef.current?.focus();
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-5 rounded-3xl border border-mist bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="size-5 text-azure" aria-hidden />
            <h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink">
              {testsCopy.summaryTitle}
            </h2>
          </div>
          <p className="text-sm text-ink-soft">{testsCopy.summaryGuide}</p>
          {mode === "preview" ? (
            <p className="text-xs font-medium text-ink-soft">{testsCopy.previewBanner}</p>
          ) : null}
        </div>

        <div className="rounded-2xl bg-mist p-4">
          <p className="text-base font-semibold text-ink">{summary.prompt}</p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-ink">{testsCopy.summaryLangLabel}</span>
          <div
            role="radiogroup"
            aria-label={testsCopy.summaryLangLabel}
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                { value: "vi", label: testsCopy.summaryLangVi },
                { value: "en", label: testsCopy.summaryLangEn },
              ] as const
            ).map((option) => {
              const checked = lang === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  disabled={submitting}
                  onClick={() => setLang(option.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      setLang(lang === "vi" ? "en" : "vi");
                    }
                  }}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    checked
                      ? "bg-azure text-white"
                      : "border border-ink/15 bg-white text-ink hover:bg-mist"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={textareaId} className="sr-only">
            {testsCopy.summaryTitle}
          </label>
          <textarea
            ref={textareaRef}
            id={textareaId}
            lang={lang}
            rows={5}
            maxLength={SUMMARY_MAX_CHARS}
            disabled={submitting || isLimitReached}
            aria-describedby={counterId}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder={testsCopy.summaryPlaceholder(lang)}
            className="w-full rounded-2xl border border-ink/15 bg-white p-4 text-base leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-azure disabled:cursor-not-allowed disabled:bg-mist/50"
          />
          <div
            id={counterId}
            className="flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums text-ink-soft"
          >
            <span>{testsCopy.summaryWordCount(wordCount)}</span>
            {mode === "learner" && remainingToday !== null ? (
              <span>{testsCopy.summaryRemaining(remainingToday, SUMMARY_DAILY_LIMIT)}</span>
            ) : null}
          </div>
        </div>

        {isLimitReached ? (
          <StateNotice>{testsCopy.summaryLimitReached}</StateNotice>
        ) : null}

        {error ? (
          <div role="alert">
            <StateNotice tone="error">{error}</StateNotice>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="button"
            tone="blue"
            disabled={submitting || isLimitReached}
            onClick={handleSubmit}
            className="w-full sm:w-auto"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {testsCopy.summarySubmitting}
              </>
            ) : (
              testsCopy.summarySubmit
            )}
          </Button>
        </div>
      </div>

      {result ? (
        <motion.div
          initial={{ opacity: 0, y: reduced ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced ? { duration: 0.15 } : { type: "spring", bounce: 0, duration: 0.35 }
          }
          className="flex flex-col gap-6 rounded-3xl border border-mist bg-white p-5 sm:p-6"
        >
          <h3
            ref={resultHeadingRef}
            tabIndex={-1}
            className="font-display text-2xl font-bold text-ink focus:outline-none"
          >
            {testsCopy.summaryResultHeading}
          </h3>

          <div className="flex flex-col gap-4 rounded-2xl bg-mist p-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <p className="font-display text-4xl font-extrabold text-ink">
                {result.score} <span className="text-xl font-bold text-ink-soft">/ 100</span>
              </p>
              {result.rubric.scaledFrom === 80 ? (
                <p className="text-xs text-ink-soft">{testsCopy.summaryScaledNote}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-white p-3">
                <p className="text-xs font-medium text-ink-soft">
                  {testsCopy.summaryKeyPointsScore}
                </p>
                <p className="font-display text-lg font-bold text-ink">
                  {result.rubric.keyPointsScore} / 60
                </p>
              </div>
              <div className="rounded-2xl bg-white p-3">
                <p className="text-xs font-medium text-ink-soft">
                  {testsCopy.summaryAccuracyScore}
                </p>
                <p className="font-display text-lg font-bold text-ink">
                  {result.rubric.accuracyScore} / 20
                </p>
                <p className="mt-1 text-xs text-ink-soft">{result.rubric.accuracyNoteVi}</p>
              </div>
              {result.rubric.languageScore !== null ? (
                <div className="rounded-2xl bg-white p-3">
                  <p className="text-xs font-medium text-ink-soft">
                    {testsCopy.summaryLanguageScore}
                  </p>
                  <p className="font-display text-lg font-bold text-ink">
                    {result.rubric.languageScore} / 20
                  </p>
                  {result.rubric.languageNoteVi ? (
                    <p className="mt-1 text-xs text-ink-soft">{result.rubric.languageNoteVi}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h4 className="text-base font-bold text-ink">{testsCopy.summaryKeyPointsHeading}</h4>
            <ul className="flex flex-col gap-3">
              {result.rubric.keyPoints.map((kp) => (
                <li
                  key={kp.index}
                  className="flex flex-col gap-2 rounded-2xl border border-mist p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={kp.status} />
                    <span className="text-sm font-semibold text-ink">
                      {kp.points} / {kp.maxPoints}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-ink" lang="en">
                    {kp.text}
                  </p>
                  <p className="text-sm text-ink-soft">{kp.noteVi}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-base font-bold text-ink">{testsCopy.summaryFeedbackHeading}</h4>
            <p className="text-base leading-relaxed text-ink">{result.feedback.summaryVi}</p>
          </div>

          <div className="flex flex-col gap-2 rounded-2xl bg-mist p-4">
            <h4 className="text-base font-bold text-ink">{testsCopy.summaryLightEditHeading}</h4>
            <p
              className="text-base leading-relaxed text-ink"
              lang={result.rubric.lang === "en" ? "en" : undefined}
            >
              {result.feedback.lightEdit}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs text-ink-soft">{testsCopy.summarySampleHint}</p>
            <div>
              <button
                type="button"
                aria-expanded={showSample}
                onClick={() => setShowSample((open) => !open)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-mist"
              >
                <ChevronDown
                  className={`size-4 transition-transform ${showSample ? "rotate-180" : ""}`}
                  aria-hidden
                />
                {showSample ? testsCopy.summaryHideSample : testsCopy.summaryShowSample}
              </button>
            </div>
            {showSample ? (
              <div className="rounded-2xl border border-mist bg-mist/60 p-4">
                <p
                  className="text-base leading-relaxed text-ink"
                  lang={summary.lang === "en" ? "en" : undefined}
                >
                  {result.sample}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              tone="outlineInk"
              onClick={handleRewrite}
              className="w-full sm:w-auto"
            >
              {testsCopy.summaryRewrite}
            </Button>
          </div>
        </motion.div>
      ) : null}
    </section>
  );
}
