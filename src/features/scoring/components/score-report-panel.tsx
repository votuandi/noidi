"use client";

import { useState, type FormEvent } from "react";
import { Check, Flag, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "../../../components/ui/button";
import { shadowingCopy } from "../../../content/shadowing";
import {
  SCORE_REPORT_NOTE_MAX_LENGTH,
  SCORE_REPORT_REASONS,
  type ScoreReportReason,
} from "../../../lib/scoring/score-reports";

export interface ScoreReportPanelProps {
  attemptId: string;
  onOpen?: () => void;
}

export type SubmitScoreReportOutcome =
  | { ok: true; duplicate: boolean; message: string }
  | { ok: false; message: string };

export async function submitScoreReportRequest(
  input: {
    attemptId: string;
    reason: ScoreReportReason | null;
    note: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<SubmitScoreReportOutcome> {
  const copy = shadowingCopy.repeat.report;

  if (!input.reason) {
    return { ok: false, message: copy.missingReason };
  }

  try {
    const response = await fetchImpl("/api/score-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: input.attemptId,
        reason: input.reason,
        note: input.note.trim() || undefined,
      }),
    });

    if (response.status === 201) {
      return { ok: true, duplicate: false, message: copy.thankYou };
    }

    if (response.status === 409) {
      return { ok: true, duplicate: true, message: copy.duplicate };
    }

    const data = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;
    return {
      ok: false,
      message:
        typeof data?.message === "string" && data.message.trim().length > 0
          ? data.message
          : copy.genericError,
    };
  } catch {
    return { ok: false, message: copy.genericError };
  }
}

export function ScoreReportPanel({ attemptId, onOpen }: ScoreReportPanelProps) {
  const copy = shadowingCopy.repeat.report;
  const reduced = useReducedMotion() ?? false;

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ScoreReportReason | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const isSubmitted = submittedMessage !== null;

  const handleToggle = () => {
    if (isSubmitted) return;
    if (!open) {
      onOpen?.();
      setError(null);
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const handleCancel = () => {
    setOpen(false);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || isSubmitted) return;

    setError(null);
    if (!reason) {
      setError(copy.missingReason);
      return;
    }

    setSubmitting(true);
    const outcome = await submitScoreReportRequest({ attemptId, reason, note });
    setSubmitting(false);

    if (outcome.ok) {
      setSubmittedMessage(outcome.message);
      setOpen(false);
    } else {
      setError(outcome.message);
    }
  };

  return (
    <div className="contents">
      <button
        type="button"
        onClick={handleToggle}
        disabled={isSubmitted}
        aria-expanded={open}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-[0.98] motion-reduce:transform-none ${
          isSubmitted
            ? "cursor-default border-good/25 bg-good/10 text-good"
            : "border-ink/15 bg-white text-ink-soft hover:bg-mist hover:text-ink"
        }`}
      >
        {isSubmitted ? (
          <Check className="size-4" aria-hidden="true" />
        ) : (
          <Flag className="size-4" aria-hidden="true" />
        )}
        {isSubmitted ? copy.submittedButton : copy.openButton}
      </button>

      {isSubmitted ? (
        <div
          role="status"
          className="mt-2 flex basis-full max-w-xl items-start gap-2.5 rounded-2xl border border-good/25 bg-good/10 px-4 py-3 text-sm font-medium text-good"
        >
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{submittedMessage}</span>
        </div>
      ) : null}

      <AnimatePresence>
        {open && !isSubmitted ? (
          <motion.div
            key="score-report-form"
            initial={{ opacity: 0, y: reduced ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -6 }}
            transition={
              reduced
                ? { duration: 0.12 }
                : { type: "spring", bounce: 0, duration: 0.25 }
            }
            className="mt-2 basis-full max-w-xl rounded-2xl border border-ink/10 bg-mist/40 p-4"
          >
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">{copy.title}</h3>
                <button
                  type="button"
                  onClick={handleCancel}
                  aria-label={copy.closeAria}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-soft transition hover:bg-mist hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-ink-soft">
                  {copy.chooseReason}
                </p>
                <div
                  role="radiogroup"
                  aria-label={copy.radiogroupAria}
                  className="flex flex-col gap-2"
                >
                  {SCORE_REPORT_REASONS.map((key) => {
                    const selected = reason === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setReason(key);
                          if (error) setError(null);
                        }}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition active:scale-[0.98] motion-reduce:transform-none ${
                          selected
                            ? "border-azure bg-azure/10 font-semibold text-ink"
                            : "border-ink/15 bg-white text-ink hover:bg-mist/60"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                            selected ? "border-azure" : "border-ink/30"
                          }`}
                        >
                          {selected ? (
                            <span className="size-2 rounded-full bg-azure" />
                          ) : null}
                        </span>
                        <span>{copy.reasons[key]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={SCORE_REPORT_NOTE_MAX_LENGTH}
                  rows={2}
                  placeholder={copy.notePlaceholder}
                  aria-label={copy.notePlaceholder}
                  className="w-full resize-none rounded-2xl border border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-azure focus:outline-none"
                />
                <span className="self-end text-xs text-ink-soft">
                  {copy.noteCounter(note.length, SCORE_REPORT_NOTE_MAX_LENGTH)}
                </span>
              </div>

              {error ? (
                <p role="alert" className="text-xs font-semibold text-bad">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Button tone="blue" type="submit" disabled={submitting}>
                  {submitting ? copy.submitting : copy.submit}
                </Button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={submitting}
                  className="inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm font-semibold text-ink-soft transition hover:bg-mist hover:text-ink disabled:opacity-50"
                >
                  {copy.cancel}
                </button>
              </div>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
