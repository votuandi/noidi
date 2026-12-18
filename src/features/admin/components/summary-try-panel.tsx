"use client";

import { useId, useState } from "react";
import { Check, CheckCircle2, CircleDot, Copy, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/content/admin";
import { testsCopy } from "@/content/tests";
import {
  countSummaryWords,
  SUMMARY_MAX_CHARS,
  SUMMARY_MIN_WORDS,
  type KeyPointStatus,
  type SummaryFull,
  type SummaryGradeResponse,
  type SummaryLang,
} from "@/features/tests/summary";
import { StateNotice } from "./state-notice";

const copy = adminCopy.testsTab;

function StatusTag({ status }: { status: KeyPointStatus }) {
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

export function SummaryTryPanel({
  summary,
  transcript,
}: {
  summary: SummaryFull;
  transcript: string;
}) {
  const textareaId = useId();
  const counterId = useId();
  const [lang, setLang] = useState<SummaryLang>(summary.lang);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SummaryGradeResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const wordCount = countSummaryWords(text);

  async function handleSubmit() {
    setError(null);
    if (wordCount < SUMMARY_MIN_WORDS) {
      setError(testsCopy.summaryTooShort);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/summary-grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          text: text.trim(),
          summary,
          transcript,
        }),
      });

      if (!response.ok) {
        let message: string = testsCopy.submitError;
        try {
          const errBody = (await response.json()) as { message?: unknown };
          if (typeof errBody.message === "string" && errBody.message.trim()) {
            message = errBody.message;
          }
        } catch {
          /* Ignore non-JSON error body. */
        }
        setError(message);
        return;
      }

      const graded = (await response.json()) as SummaryGradeResponse;
      setResult(graded);
      setCopied(false);
    } catch {
      setError(testsCopy.submitError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyJson() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(result.rubric, null, 2));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-azure/20 bg-mist/40 p-5 sm:p-6">
      <p className="text-sm text-ink-soft">{copy.summaryTryHint}</p>

      <div className="flex flex-wrap items-center justify-between gap-3">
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

        <Button
          type="button"
          tone="outlineInk"
          disabled={submitting || !summary.sample.trim()}
          onClick={() => {
            setLang(summary.lang);
            setText(summary.sample);
            setError(null);
          }}
        >
          {copy.summaryTryUseSample}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={textareaId} className="sr-only">
          {testsCopy.summaryTitle}
        </label>
        <textarea
          id={textareaId}
          lang={lang}
          rows={4}
          maxLength={SUMMARY_MAX_CHARS}
          disabled={submitting}
          aria-describedby={counterId}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          placeholder={testsCopy.summaryPlaceholder(lang)}
          className="w-full rounded-2xl border border-ink/15 bg-white p-4 text-base leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-azure disabled:opacity-60"
        />
        <p id={counterId} className="text-sm tabular-nums text-ink-soft">
          {testsCopy.summaryWordCount(wordCount)}
        </p>
      </div>

      {error ? (
        <div role="alert">
          <StateNotice tone="error">{error}</StateNotice>
        </div>
      ) : null}

      <div>
        <Button type="button" tone="blue" disabled={submitting} onClick={handleSubmit}>
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {copy.summaryTrySubmitting}
            </>
          ) : (
            copy.summaryTrySubmit
          )}
        </Button>
      </div>

      {result ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-mist bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-extrabold text-ink">
              {result.score} <span className="text-lg font-bold text-ink-soft">/ 100</span>
            </p>
            <span className="rounded-full bg-mist px-3 py-1 text-xs font-medium text-ink-soft">
              {result.model}
            </span>
          </div>

          <ul className="flex flex-col gap-2">
            {result.rubric.keyPoints.map((kp) => (
              <li
                key={kp.index}
                className="flex flex-col gap-1.5 rounded-2xl border border-mist p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusTag status={kp.status} />
                  <span className="text-sm font-semibold text-ink">
                    {kp.points} / {kp.maxPoints}
                  </span>
                </div>
                <p className="text-sm font-semibold text-ink" lang="en">
                  {kp.text}
                </p>
                <p className="text-xs text-ink-soft">{kp.noteVi}</p>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-1">
            <p className="text-sm font-bold text-ink">{testsCopy.summaryFeedbackHeading}</p>
            <p className="text-sm text-ink">{result.feedback.summaryVi}</p>
          </div>

          <div className="flex flex-col gap-1 rounded-2xl bg-mist p-3">
            <p className="text-sm font-bold text-ink">{testsCopy.summaryLightEditHeading}</p>
            <p
              className="text-sm text-ink"
              lang={result.rubric.lang === "en" ? "en" : undefined}
            >
              {result.feedback.lightEdit}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">{copy.summaryTryRubricJson}</p>
              <Button type="button" tone="mist" onClick={handleCopyJson}>
                {copied ? (
                  <>
                    <Check className="size-4" aria-hidden />
                    {copy.summaryTryCopied}
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden />
                    {copy.summaryTryCopyJson}
                  </>
                )}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-2xl bg-ink p-4 text-xs text-white">
              {JSON.stringify(result.rubric, null, 2)}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}
