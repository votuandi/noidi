"use client";

import { useRef, type RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Headphones,
  Minus,
  Play,
  RotateCcw,
  Square,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import type {
  ErrorGroupComparison,
  ListeningPartKey,
  ListeningResultPayload,
  MissedSourceKey,
} from "../results";

const copy = testsCopy.result;

const PART_CARDS: readonly { key: ListeningPartKey; label: string }[] = [
  { key: "mcq", label: testsCopy.parts.mcq },
  { key: "gap", label: testsCopy.parts.gaps },
  { key: "dictation", label: testsCopy.parts.dictation },
  { key: "summary", label: testsCopy.parts.summary },
];

const SOURCE_LABELS: Record<MissedSourceKey, string> = {
  mcq: testsCopy.parts.mcq,
  gap: testsCopy.parts.gaps,
  dictation: testsCopy.parts.dictation,
};

function formatScore(score: number): string {
  return `${Math.round(score)}%`;
}

function TrendBadge({ item }: { item: ErrorGroupComparison }) {
  if (item.trend === "better") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-good/15 px-3 py-1 text-xs font-semibold text-ink">
        <TrendingDown aria-hidden className="size-3.5 text-good" />
        {copy.trends.better}
      </span>
    );
  }
  if (item.trend === "worse") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-bad/15 px-3 py-1 text-xs font-semibold text-ink">
        <TrendingUp aria-hidden className="size-3.5 text-bad" />
        {copy.trends.worse}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink-soft">
      <Minus aria-hidden className="size-3.5 text-ink-soft" />
      {item.trend === "same" ? copy.trends.same : copy.trends.none}
    </span>
  );
}

export function ListeningResultView({
  result,
  audioUrl,
  mode,
  isFinalizing,
  finalizeError,
  onFinalize,
  onStartMcq,
  onGoShadowing,
  onRetake,
  headingRef,
}: {
  result: ListeningResultPayload;
  audioUrl: string | null;
  mode: "learner" | "preview";
  isFinalizing: boolean;
  finalizeError: string | null;
  onFinalize: () => void;
  onStartMcq: () => void;
  onGoShadowing: () => void;
  onRetake: () => void;
  headingRef?: RefObject<HTMLHeadingElement | null>;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clip = useClipPlayer(audioRef);
  const reduced = useReducedMotion();

  const hasPending = result.pendingParts.length > 0;
  const latest = result.latest;

  return (
    <motion.div
      initial={{ opacity: 0, y: reduced ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.2 } : { type: "spring", bounce: 0, duration: 0.4 }}
      className="flex flex-col gap-6"
    >
      {audioUrl ? <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" /> : null}

      {mode === "preview" ? (
        <StateNotice>{testsCopy.previewBanner}</StateNotice>
      ) : null}

      {finalizeError ? (
        <StateNotice
          tone="error"
          action={
            <Button tone="mist" onClick={onFinalize} disabled={isFinalizing}>
              {testsCopy.retry}
            </Button>
          }
        >
          {finalizeError}
        </StateNotice>
      ) : null}

      {hasPending ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-azure/25 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-ink">{copy.pendingNotice}</p>
          <Button
            tone="blue"
            onClick={onFinalize}
            disabled={isFinalizing}
            className="w-full shrink-0 active:scale-[0.98] motion-reduce:transform-none sm:w-auto"
          >
            {isFinalizing ? copy.finalizing : copy.viewResultCta}
          </Button>
        </div>
      ) : null}

      {!latest && isFinalizing ? (
        <section
          aria-labelledby="listening-result-heading"
          className="flex flex-col items-start gap-3 rounded-3xl bg-mist p-5 sm:p-8"
        >
          <h2
            id="listening-result-heading"
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-2xl font-bold text-ink focus:outline-none"
          >
            {copy.heading}
          </h2>
          <p role="status" className="text-base text-ink-soft">
            {copy.finalizing}
          </p>
        </section>
      ) : !latest ? (
        <section
          aria-labelledby="listening-result-heading"
          className="flex flex-col items-start gap-4 rounded-3xl bg-mist p-5 sm:p-8"
        >
          <h2
            id="listening-result-heading"
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-2xl font-bold text-ink focus:outline-none"
          >
            {copy.emptyTitle}
          </h2>
          <p className="text-base text-ink-soft">{copy.emptyBody}</p>
          <Button
            tone="blue"
            onClick={onStartMcq}
            className="active:scale-[0.98] motion-reduce:transform-none"
          >
            {copy.emptyAction}
          </Button>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="listening-result-heading"
            className="flex flex-col gap-5 rounded-3xl bg-mist p-5 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="listening-result-heading"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-2xl font-bold text-ink focus:outline-none"
              >
                {copy.heading}
              </h2>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft">
                {copy.attemptLabel(latest.attemptNo)}
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-3">
                <span className="font-display text-4xl font-extrabold tabular-nums text-azure sm:text-5xl">
                  {formatScore(latest.overallScore)}
                </span>
                <span className="text-base font-semibold text-ink">{copy.overallLabel}</span>
              </div>
              <p className="text-sm text-ink-soft tabular-nums">
                {copy.firstLabel}:{" "}
                <strong className="font-semibold text-ink">
                  {formatScore(result.first?.overallScore ?? latest.overallScore)}
                </strong>
                {" · "}
                {copy.bestLabel}:{" "}
                <strong className="font-semibold text-ink">
                  {formatScore(result.best?.overallScore ?? latest.overallScore)}
                </strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PART_CARDS.map((part) => {
                const value = latest.scores[part.key];
                return (
                  <div
                    key={part.key}
                    className="flex flex-col gap-1 rounded-2xl border border-ink/10 bg-white p-4"
                  >
                    <span className="text-xs font-medium text-ink-soft">{part.label}</span>
                    {value !== null ? (
                      <span className="font-display text-2xl font-bold tabular-nums text-ink">
                        {formatScore(value)}
                      </span>
                    ) : (
                      <span className="text-sm font-medium text-ink-soft">{copy.skipped}</span>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-sm text-ink-soft">{copy.weightHint}</p>
          </section>

          <section
            aria-labelledby="listening-errors-heading"
            className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-8"
          >
            <div className="flex flex-col gap-1">
              <h3 id="listening-errors-heading" className="font-display text-xl font-bold text-ink">
                {copy.errorStatsHeading}
              </h3>
              <p className="text-sm text-ink-soft">
                {result.recentLessonCount > 0
                  ? copy.recentBaseline(result.recentLessonCount)
                  : copy.noRecentBaseline}
              </p>
            </div>

            <ul className="flex flex-col gap-2">
              {result.recentComparison.map((item) => {
                const noDiagnosticParts =
                  latest.scores.gap === null && latest.scores.dictation === null;
                const displayItem = noDiagnosticParts
                  ? { ...item, trend: "none" as const }
                  : item;
                return (
                  <li
                    key={item.group}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink/10 bg-white p-4"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold text-ink">
                        {copy.errorGroups[item.group]}
                      </span>
                      <span className="text-xs text-ink-soft tabular-nums">
                        {copy.errorCount(item.current)}
                        {item.recentAvg !== null ? ` · ${copy.avgCount(item.recentAvg)}` : ""}
                      </span>
                    </div>
                    <TrendBadge item={displayItem} />
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            aria-labelledby="listening-missed-heading"
            className="flex flex-col gap-4 rounded-3xl bg-mist p-5 sm:p-8"
          >
            <div className="flex flex-col gap-1">
              <h3 id="listening-missed-heading" className="font-display text-xl font-bold text-ink">
                {copy.missedHeading}
              </h3>
              <p className="text-sm text-ink-soft">{copy.missedSub}</p>
            </div>

            {clip.error ? <StateNotice tone="error">{testsCopy.audioError}</StateNotice> : null}

            {result.missedSentences.length === 0 ? (
              <div className="rounded-2xl border border-ink/10 bg-white p-4 text-sm text-ink">
                {copy.missedEmpty}
              </div>
            ) : (
              <ol className="flex flex-col gap-3">
                {result.missedSentences.map((sentence) => {
                  const key = `missed-${sentence.segmentId}`;
                  const isPlaying = clip.playing === key;
                  return (
                    <li
                      key={sentence.segmentId}
                      className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-white p-4"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-ink-soft">
                          {sentence.speaker}
                        </span>
                        <p lang="en" className="text-base leading-relaxed text-ink sm:text-lg">
                          “{sentence.text}”
                        </p>
                        {sentence.vi ? (
                          <p className="text-sm text-ink-soft">{sentence.vi}</p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {sentence.sources.map((src) => (
                          <span
                            key={src}
                            className="rounded-full bg-mist px-3 py-1 text-xs font-medium text-ink"
                          >
                            {SOURCE_LABELS[src]}
                          </span>
                        ))}
                        <span className="rounded-full bg-azure/10 px-3 py-1 text-xs font-semibold text-azure">
                          {copy.priorityBadge}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {audioUrl ? (
                          <button
                            type="button"
                            aria-pressed={isPlaying}
                            onClick={() =>
                              clip.play(key, {
                                startMs: sentence.startMs,
                                endMs: sentence.endMs,
                              })
                            }
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink transition-transform hover:bg-mist active:scale-[0.98] motion-reduce:transform-none"
                          >
                            {isPlaying ? (
                              <Square aria-hidden className="size-4 text-azure" />
                            ) : (
                              <Play aria-hidden className="size-4 text-azure" />
                            )}
                            {isPlaying ? copy.stopReplay : copy.replay}
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled
                          className="inline-flex min-h-11 cursor-not-allowed items-center gap-2 rounded-full bg-mist px-4 py-2 text-xs font-medium text-ink-soft opacity-75"
                        >
                          <Headphones aria-hidden className="size-4" />
                          {copy.commuteSoon}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              tone="blue"
              onClick={onGoShadowing}
              className="w-full active:scale-[0.98] motion-reduce:transform-none sm:w-auto"
            >
              <span>{copy.toShadowing}</span>
              <ArrowRight aria-hidden className="size-4" />
            </Button>
            <Button
              tone="outlineInk"
              onClick={onRetake}
              className="w-full active:scale-[0.98] motion-reduce:transform-none sm:w-auto"
            >
              <RotateCcw aria-hidden className="size-4" />
              <span>{copy.retakeTest}</span>
            </Button>
          </div>
        </>
      )}
    </motion.div>
  );
}
