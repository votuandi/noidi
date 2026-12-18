"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Square,
  Volume2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { testsCopy } from "@/content/tests";
import { StateNotice } from "@/features/admin/components/state-notice";
import { useClipPlayer } from "@/features/vocab/use-clip-player";
import {
  buildSegmentRuns,
  GAP_ERROR_GROUPS,
  type GapGradeResponse,
  type GapPublicItem,
  type GapResultItem,
  type GapSegment,
} from "../gaps";

export type GapTestProps = {
  segments: GapSegment[];
  gaps: GapPublicItem[];
  audioUrl: string | null;
  mode: "learner" | "preview";
  onSubmit: (answers: Record<string, string>) => Promise<GapGradeResponse>;
};

const MAX_PLAYS = 3;

function inputWidthClass(wordCount: number): string {
  if (wordCount <= 1) return "w-28 sm:w-36";
  if (wordCount === 2) return "w-40 sm:w-48";
  return "w-48 sm:w-60";
}

export function GapTest({ segments, gaps, audioUrl, mode, onSubmit }: GapTestProps) {
  const reduced = useReducedMotion() ?? false;
  const clipAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const focusedInputRef = useRef<HTMLInputElement | null>(null);
  const { playing, error: clipError, play, stop } = useClipPlayer(clipAudioRef);

  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [playCounts, setPlayCounts] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [result, setResult] = useState<GapGradeResponse | null>(null);
  const [lastPlayedSegmentId, setLastPlayedSegmentId] = useState<string | null>(null);
  const [noAudioSegmentId, setNoAudioSegmentId] = useState<string | null>(null);

  useEffect(() => {
    if (result) {
      resultHeadingRef.current?.focus();
    }
  }, [result]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let prevHeight = vv.height;
    const handleResize = () => {
      const nextHeight = vv.height;
      const shrunk = nextHeight < prevHeight;
      prevHeight = nextHeight;
      if (shrunk && focusedInputRef.current && document.activeElement === focusedInputRef.current) {
        focusedInputRef.current.closest("[data-gap-segment]")?.scrollIntoView({
          block: "center",
          behavior: reduced ? "auto" : "smooth",
        });
      }
    };
    vv.addEventListener("resize", handleResize);
    return () => vv.removeEventListener("resize", handleResize);
  }, [reduced]);

  const gapsBySegment = useMemo(() => {
    const map = new Map<string, GapPublicItem[]>();
    for (const gap of gaps) {
      const list = map.get(gap.segmentId);
      if (list) {
        list.push(gap);
      } else {
        map.set(gap.segmentId, [gap]);
      }
    }
    return map;
  }, [gaps]);

  const gapOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    let order = 1;
    for (const seg of segments) {
      const segGaps = gapsBySegment.get(seg.id);
      if (!segGaps) continue;
      const sorted = [...segGaps].sort((a, b) =>
        a.wordStart !== b.wordStart ? a.wordStart - b.wordStart : a.id.localeCompare(b.id),
      );
      for (const gap of sorted) {
        map.set(gap.id, order);
        order += 1;
      }
    }
    for (const gap of gaps) {
      if (!map.has(gap.id)) {
        map.set(gap.id, order);
        order += 1;
      }
    }
    return map;
  }, [segments, gaps, gapsBySegment]);

  const resultById = useMemo(() => {
    const map = new Map<string, GapResultItem>();
    if (result) {
      for (const item of result.results) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [result]);

  const filledCount = useMemo(
    () => gaps.reduce((count, g) => ((inputs[g.id] ?? "").trim().length > 0 ? count + 1 : count), 0),
    [gaps, inputs],
  );

  const handlePlaySegment = (seg: GapSegment) => {
    if (playing === seg.id) {
      stop();
      return;
    }
    const used = playCounts[seg.id] ?? 0;
    if (!result && used >= MAX_PLAYS) return;
    if (!audioUrl) {
      setNoAudioSegmentId(seg.id);
      return;
    }
    setNoAudioSegmentId(null);
    setLastPlayedSegmentId(seg.id);
    play(seg.id, { startMs: seg.startMs, endMs: seg.endMs });
    if (!result) {
      setPlayCounts((prev) => ({ ...prev, [seg.id]: (prev[seg.id] ?? 0) + 1 }));
    }
  };

  const handleSubmit = async () => {
    if (gaps.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      const payloadAnswers: Record<string, string> = {};
      for (const gap of gaps) {
        payloadAnswers[gap.id] = inputs[gap.id] ?? "";
      }
      const graded = await onSubmit(payloadAnswers);
      stop();
      setResult(graded);
    } catch {
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    stop();
    setInputs({});
    setPlayCounts({});
    setResult(null);
    setSubmitError(false);
    setLastPlayedSegmentId(null);
    setNoAudioSegmentId(null);
  };

  const motionTransition = reduced
    ? { duration: 0.2 }
    : { type: "spring" as const, bounce: 0, duration: 0.35 };

  const activeGroups = useMemo(
    () => (result ? GAP_ERROR_GROUPS.filter((g) => Boolean(result.byGroup[g])) : []),
    [result],
  );

  return (
    <section className="flex flex-col gap-6 rounded-3xl bg-mist p-5 sm:p-8">
      <audio ref={clipAudioRef} src={audioUrl ?? undefined} preload="metadata" className="hidden" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink focus:outline-none">
            {testsCopy.gapsTitle}
          </h2>
          <p className="text-sm text-ink-soft">{testsCopy.gapsGuide}</p>
        </div>

        {mode === "preview" ? (
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-sun/40 px-4 py-1.5 text-sm font-semibold text-ink">
            <Eye aria-hidden className="size-4 shrink-0" />
            {testsCopy.previewBanner}
          </span>
        ) : null}
      </div>

      {gaps.length === 0 ? (
        <StateNotice>{testsCopy.gapsEmpty}</StateNotice>
      ) : (
        <div className={`flex flex-col gap-6 ${!result ? "pb-[45vh] sm:pb-0" : ""}`}>
          {result ? (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={motionTransition}
              className="flex flex-col gap-4 rounded-2xl border border-ink/15 bg-white p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                  <h3
                    ref={resultHeadingRef}
                    tabIndex={-1}
                    className="text-sm font-semibold text-ink-soft focus:outline-none"
                  >
                    {testsCopy.gapsResultHeading}
                  </h3>
                  <p className="font-display text-2xl font-extrabold text-ink">
                    {testsCopy.gapsResultSummary(
                      result.correctCount + result.nearCount,
                      result.totalCount,
                      result.score,
                    )}
                  </p>
                </div>
                <Button tone="outlineInk" onClick={handleRetake} className="w-full sm:w-auto">
                  <RotateCcw aria-hidden className="size-4" />
                  {testsCopy.retake}
                </Button>
              </div>

              {activeGroups.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 border-t border-ink/10 pt-4 sm:grid-cols-4">
                  {activeGroups.map((group) => {
                    const stat = result.byGroup[group];
                    if (!stat) return null;
                    const passed = stat.correct + stat.near;
                    return (
                      <div
                        key={group}
                        className="flex flex-col gap-0.5 rounded-xl bg-mist px-3 py-2 text-ink"
                      >
                        <span className="text-xs font-semibold text-ink-soft">
                          {testsCopy.gapGroups[group]}
                        </span>
                        <span className="text-sm font-bold text-ink">
                          {passed}/{stat.total} · {Math.round(stat.accuracy)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </motion.div>
          ) : null}

          <div className="flex flex-col gap-4">
            {segments.map((seg) => {
              const segGaps = gapsBySegment.get(seg.id) ?? [];
              const runs = buildSegmentRuns(seg.words, segGaps);
              const isPlaying = playing === seg.id;
              const used = playCounts[seg.id] ?? 0;
              const limitReached = !result && used >= MAX_PLAYS;
              const segResults = [...segGaps]
                .sort((a, b) => (a.wordStart !== b.wordStart ? a.wordStart - b.wordStart : a.id.localeCompare(b.id)))
                .map((g) => resultById.get(g.id))
                .filter((r): r is GapResultItem => Boolean(r));

              const playLabel = isPlaying
                ? testsCopy.gapsPlaying
                : result
                  ? testsCopy.gapsPlayUnlimited
                  : limitReached
                    ? testsCopy.gapsLimitReached(MAX_PLAYS)
                    : testsCopy.gapsPlay(used, MAX_PLAYS);

              return (
                <article
                  key={seg.id}
                  data-gap-segment={seg.id}
                  className={`flex scroll-my-24 flex-col gap-3 rounded-2xl border border-ink/15 bg-white p-4 sm:p-5 ${
                    isPlaying ? "ring-2 ring-azure/40" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-soft">
                      {seg.speaker ? `${seg.speaker} · ${seg.id}` : seg.id}
                    </span>

                    <button
                      type="button"
                      disabled={limitReached && !isPlaying}
                      aria-pressed={isPlaying}
                      onClick={() => handlePlaySegment(seg)}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-transform active:scale-[0.98] disabled:active:scale-100 motion-reduce:active:scale-100 ${
                        isPlaying
                          ? "bg-azure text-white"
                          : limitReached
                            ? "cursor-not-allowed bg-mist text-ink opacity-50"
                            : "bg-mist text-ink hover:bg-azure/15"
                      }`}
                    >
                      {isPlaying ? (
                        <Square aria-hidden className="size-4 shrink-0" />
                      ) : (
                        <Volume2 aria-hidden className="size-4 shrink-0" />
                      )}
                      <span>{playLabel}</span>
                    </button>
                  </div>

                  {noAudioSegmentId === seg.id ? (
                    <StateNotice tone="error">{testsCopy.gapsNoAudio}</StateNotice>
                  ) : null}

                  {clipError && lastPlayedSegmentId === seg.id ? (
                    <StateNotice tone="error">{testsCopy.audioError}</StateNotice>
                  ) : null}

                  <p lang="en" className="text-lg leading-[2.2] text-ink">
                    {runs.map((run, idx) => (
                      <Fragment key={run.type === "gap" ? run.gap.id : `${seg.id}-t-${idx}`}>
                        {idx > 0 ? " " : null}
                        {run.type === "text" ? (
                          <span>{run.text}</span>
                        ) : (
                          (() => {
                            const itemResult = resultById.get(run.gap.id);
                            const inputTone = !itemResult
                              ? "border-ink/25 bg-white text-ink"
                              : itemResult.status === "correct"
                                ? "border-good/40 bg-good/10 text-good"
                                : itemResult.status === "near"
                                  ? "border-warn/50 bg-warn/10 text-warn"
                                  : "border-bad/40 bg-bad/10 text-bad";
                            const order = gapOrderMap.get(run.gap.id) ?? 1;

                            return (
                              <span className="inline-flex max-w-full items-baseline gap-0.5 align-baseline">
                                {run.leadingPunct ? <span>{run.leadingPunct}</span> : null}
                                <input
                                  type="text"
                                  lang="en"
                                  aria-label={testsCopy.gapsInputAria(order, seg.id)}
                                  autoComplete="off"
                                  autoCapitalize="none"
                                  autoCorrect="off"
                                  spellCheck={false}
                                  maxLength={120}
                                  readOnly={Boolean(result)}
                                  disabled={submitting}
                                  value={inputs[run.gap.id] ?? ""}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.preventDefault();
                                  }}
                                  onFocus={(e) => {
                                    focusedInputRef.current = e.currentTarget;
                                    e.currentTarget.closest("[data-gap-segment]")?.scrollIntoView({
                                      block: "center",
                                      behavior: reduced ? "auto" : "smooth",
                                    });
                                  }}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setInputs((prev) => ({ ...prev, [run.gap.id]: nextVal }));
                                  }}
                                  className={`min-h-11 max-w-full rounded-xl border-2 px-3 py-1.5 text-base font-semibold sm:text-lg ${inputWidthClass(run.gap.wordCount)} ${inputTone}`}
                                />
                                {run.trailingPunct ? <span>{run.trailingPunct}</span> : null}
                              </span>
                            );
                          })()
                        )}
                      </Fragment>
                    ))}
                  </p>

                  {segResults.length > 0 ? (
                    <div className="flex flex-col gap-2 border-t border-ink/10 pt-3">
                      {segResults.map((item) => {
                        const extras = item.acceptedAnswers.slice(1);
                        const statusClass =
                          item.status === "correct"
                            ? "border-good/40 bg-good/10 text-good"
                            : item.status === "near"
                              ? "border-warn/50 bg-warn/10 text-warn"
                              : "border-bad/40 bg-bad/10 text-bad";

                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center gap-2 text-sm text-ink"
                          >
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusClass}`}
                            >
                              {item.status === "correct" ? (
                                <>
                                  <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                                  {testsCopy.correctBadge}
                                </>
                              ) : item.status === "near" ? (
                                <>
                                  <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                                  {testsCopy.gapsNearBadge}
                                </>
                              ) : (
                                <>
                                  <XCircle aria-hidden className="size-3.5 shrink-0" />
                                  {testsCopy.wrongBadge}
                                </>
                              )}
                            </span>

                            <span className="inline-flex items-center rounded-full bg-mist px-2.5 py-0.5 text-xs font-semibold text-ink">
                              {testsCopy.gapsGroupLabel} {testsCopy.gapGroups[item.group]}
                            </span>

                            {item.status === "near" ? (
                              <span className="text-ink-soft">
                                {testsCopy.gapsNearHint}{" "}
                                <strong lang="en" className="font-semibold text-ink">
                                  {item.canonicalAnswer}
                                </strong>
                              </span>
                            ) : item.status === "wrong" ? (
                              <span className="text-ink-soft">
                                {testsCopy.gapsAnswerLabel}{" "}
                                <strong lang="en" className="font-semibold text-ink">
                                  {item.canonicalAnswer}
                                </strong>
                              </span>
                            ) : null}

                            {extras.length > 0 && item.status !== "correct" ? (
                              <span className="text-xs text-ink-soft">
                                ({testsCopy.gapsAcceptedAlso}{" "}
                                <span lang="en" className="font-medium text-ink">
                                  {extras.join(", ")}
                                </span>
                                )
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>

          {!result ? (
            <div className="flex flex-col gap-4">
              {submitError ? (
                <StateNotice
                  tone="error"
                  action={
                    <Button tone="outlineInk" onClick={() => void handleSubmit()}>
                      {testsCopy.retry}
                    </Button>
                  }
                >
                  {testsCopy.submitError}
                </StateNotice>
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-ink-soft">
                  {testsCopy.gapsFilledCount(filledCount, gaps.length)}
                </p>
                <Button
                  tone="blue"
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="w-full sm:w-auto"
                >
                  {submitting ? testsCopy.submitting : testsCopy.gapsCheck}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
