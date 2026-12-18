"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Gauge,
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
  DICTATION_ERROR_KINDS,
  type DictationErrorItem,
  type DictationErrorKind,
  type DictationGradeResponse,
  type DictationPublicItem,
  type DictationResultItem,
  type DictationSegment,
} from "../dictation";

export type DictationTestProps = {
  items: DictationPublicItem[];
  segments: DictationSegment[];
  audioUrl: string | null;
  mode: "learner" | "preview";
  onSubmit: (answers: Record<string, string>) => Promise<DictationGradeResponse>;
};

const MAX_PLAYS = 3;

function errorBadgeClass(kind: DictationErrorKind): string {
  switch (kind) {
    case "missing-function-word":
    case "missing-word":
      return "border-warn/50 bg-warn/10 text-ink";
    case "missing-final-sound":
    case "wrong-word":
      return "border-bad/40 bg-bad/10 text-bad";
    case "extra-word":
      return "border-ink/20 bg-mist text-ink-soft";
  }
}

export function DictationTest({
  items,
  segments,
  audioUrl,
  mode,
  onSubmit,
}: DictationTestProps) {
  const reduced = useReducedMotion() ?? false;
  const clipAudioRef = useRef<HTMLAudioElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const { playing, error: clipError, play, stop } = useClipPlayer(clipAudioRef);

  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [playCounts, setPlayCounts] = useState<Record<string, number>>({});
  const [speeds, setSpeeds] = useState<Record<string, 1 | 0.75>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [result, setResult] = useState<DictationGradeResponse | null>(null);
  const [lastPlayedItemId, setLastPlayedItemId] = useState<string | null>(null);
  const [noAudioItemId, setNoAudioItemId] = useState<string | null>(null);

  useEffect(() => {
    if (result) {
      resultHeadingRef.current?.focus();
    }
  }, [result]);

  const segmentById = useMemo(() => {
    const map = new Map<string, DictationSegment>();
    for (const seg of segments) {
      map.set(seg.id, seg);
    }
    return map;
  }, [segments]);

  const resultById = useMemo(() => {
    const map = new Map<string, DictationResultItem>();
    if (result) {
      for (const r of result.results) {
        map.set(r.id, r);
      }
    }
    return map;
  }, [result]);

  const typedCount = useMemo(
    () =>
      items.reduce(
        (count, item) => ((inputs[item.id] ?? "").trim().length > 0 ? count + 1 : count),
        0,
      ),
    [items, inputs],
  );

  const activeKinds = useMemo(
    () => (result ? DICTATION_ERROR_KINDS.filter((k) => (result.byKind[k] ?? 0) > 0) : []),
    [result],
  );

  const handlePlaySentence = (item: DictationPublicItem, seg: DictationSegment | undefined) => {
    if (!seg) return;
    if (playing === item.id) {
      stop();
      return;
    }
    const used = playCounts[item.id] ?? 0;
    if (!result && used >= MAX_PLAYS) return;
    if (!audioUrl) {
      setNoAudioItemId(item.id);
      return;
    }
    setNoAudioItemId(null);
    setLastPlayedItemId(item.id);
    const speed = speeds[item.id] ?? 1;
    play(item.id, { startMs: seg.startMs, endMs: seg.endMs }, { playbackRate: speed });
    if (!result) {
      setPlayCounts((prev) => ({ ...prev, [item.id]: (prev[item.id] ?? 0) + 1 }));
    }
  };

  const handleToggleSpeed = (itemId: string) => {
    const current = speeds[itemId] ?? 1;
    const next: 1 | 0.75 = current === 1 ? 0.75 : 1;
    setSpeeds((prev) => ({ ...prev, [itemId]: next }));
    if (
      clipAudioRef.current &&
      (playing === itemId || (playing !== null && playing.startsWith(`${itemId}-e`)))
    ) {
      clipAudioRef.current.playbackRate = next;
    }
  };

  const handlePlayError = (itemId: string, err: DictationErrorItem) => {
    if (playing === err.id) {
      stop();
      return;
    }
    if (!audioUrl) {
      setNoAudioItemId(itemId);
      return;
    }
    setNoAudioItemId(null);
    setLastPlayedItemId(itemId);
    const speed = speeds[itemId] ?? 1;
    play(err.id, { startMs: err.startMs, endMs: err.endMs }, { playbackRate: speed });
  };

  const handleSubmit = async () => {
    if (items.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      const payloadAnswers: Record<string, string> = {};
      for (const item of items) {
        payloadAnswers[item.id] = inputs[item.id] ?? "";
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
    setLastPlayedItemId(null);
    setNoAudioItemId(null);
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
            {testsCopy.dictationTitle}
          </h2>
          <p className="text-sm text-ink-soft">{testsCopy.dictationGuide}</p>
        </div>

        {mode === "preview" ? (
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-sun/40 px-4 py-1.5 text-sm font-semibold text-ink">
            <Eye aria-hidden className="size-4 shrink-0" />
            {testsCopy.previewBanner}
          </span>
        ) : null}
      </div>

      {items.length === 0 ? (
        <StateNotice>{testsCopy.dictationEmpty}</StateNotice>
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
                    {testsCopy.dictationResultHeading}
                  </h3>
                  <p className="font-display text-2xl font-extrabold text-ink">
                    {testsCopy.dictationResultSummary(
                      result.score,
                      result.totalSentences,
                      result.totalErrors,
                    )}
                  </p>
                </div>
                <Button tone="outlineInk" onClick={handleRetake} className="w-full sm:w-auto">
                  <RotateCcw aria-hidden className="size-4" />
                  {testsCopy.retake}
                </Button>
              </div>

              {activeKinds.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 border-t border-ink/10 pt-4 sm:grid-cols-3">
                  {activeKinds.map((kind) => {
                    const count = result.byKind[kind] ?? 0;
                    return (
                      <div
                        key={kind}
                        className="flex flex-col gap-0.5 rounded-xl bg-mist px-3 py-2 text-ink"
                      >
                        <span className="text-xs font-semibold text-ink-soft">
                          {testsCopy.dictationErrorKinds[kind]}
                        </span>
                        <span className="text-sm font-bold text-ink">{count}</span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </motion.div>
          ) : null}

          <div className="flex flex-col gap-4">
            {items.map((item, idx) => {
              const seg = segmentById.get(item.segmentId);
              const itemResult = resultById.get(item.id);
              const speed = speeds[item.id] ?? 1;
              const used = playCounts[item.id] ?? 0;
              const isPlayingSentence = playing === item.id;
              const isCardPlaying =
                isPlayingSentence || (playing !== null && playing.startsWith(`${item.id}-e`));
              const limitReached = !result && used >= MAX_PLAYS;

              const playLabel = isPlayingSentence
                ? testsCopy.gapsPlaying
                : result
                  ? testsCopy.gapsPlayUnlimited
                  : limitReached
                    ? testsCopy.gapsLimitReached(MAX_PLAYS)
                    : testsCopy.gapsPlay(used, MAX_PLAYS);

              const headerParts = [testsCopy.questionCounter(idx + 1, items.length)];
              if (seg?.speaker) headerParts.push(seg.speaker);
              headerParts.push(item.segmentId);

              return (
                <article
                  key={item.id}
                  className={`flex scroll-my-24 flex-col gap-3 rounded-2xl border border-ink/15 bg-white p-4 sm:p-5 ${
                    isCardPlaying ? "ring-2 ring-azure/40" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-soft">
                      {headerParts.join(" · ")}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!seg || (limitReached && !isPlayingSentence)}
                        aria-pressed={isPlayingSentence}
                        onClick={() => handlePlaySentence(item, seg)}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-transform active:scale-[0.98] disabled:active:scale-100 motion-reduce:active:scale-100 ${
                          isPlayingSentence
                            ? "bg-azure text-white"
                            : limitReached || !seg
                              ? "cursor-not-allowed bg-mist text-ink opacity-50"
                              : "bg-mist text-ink hover:bg-azure/15"
                        }`}
                      >
                        {isPlayingSentence ? (
                          <Square aria-hidden className="size-4 shrink-0" />
                        ) : (
                          <Volume2 aria-hidden className="size-4 shrink-0" />
                        )}
                        <span>{playLabel}</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={speed === 0.75}
                        aria-label={testsCopy.dictationSpeedAria(idx + 1, speed)}
                        onClick={() => handleToggleSpeed(item.id)}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
                          speed === 0.75
                            ? "border-azure/40 bg-azure/15 text-azure"
                            : "border-ink/20 bg-white text-ink hover:bg-mist"
                        }`}
                      >
                        <Gauge aria-hidden className="size-4 shrink-0" />
                        <span>{testsCopy.dictationSpeed(speed)}</span>
                      </button>
                    </div>
                  </div>

                  {noAudioItemId === item.id ? (
                    <StateNotice tone="error">{testsCopy.gapsNoAudio}</StateNotice>
                  ) : null}

                  {clipError && lastPlayedItemId === item.id ? (
                    <StateNotice tone="error">{testsCopy.audioError}</StateNotice>
                  ) : null}

                  <textarea
                    lang="en"
                    rows={2}
                    maxLength={400}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    readOnly={Boolean(result)}
                    disabled={submitting}
                    aria-label={testsCopy.dictationInputAria(idx + 1, item.segmentId)}
                    placeholder={testsCopy.dictationInputPlaceholder}
                    value={inputs[item.id] ?? ""}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setInputs((prev) => ({ ...prev, [item.id]: nextVal }));
                    }}
                    className="w-full rounded-xl border-2 border-ink/20 bg-white px-3.5 py-2.5 text-base leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-azure disabled:opacity-60 sm:text-lg"
                  />

                  {itemResult ? (
                    <div className="flex flex-col gap-3 border-t border-ink/10 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-ink">
                          {testsCopy.dictationSentenceScore(itemResult.score)}
                        </span>
                        {itemResult.errors.length === 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-good/30 bg-good/10 px-3 py-1 text-xs font-semibold text-good">
                            <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                            {testsCopy.dictationPerfect}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                          <span className="font-semibold text-ink">{testsCopy.dictationDiffLabel}:</span>
                          <span className="rounded border border-good/30 bg-good/10 px-2 py-0.5 font-medium text-good">
                            {testsCopy.dictationLegend.correct}
                          </span>
                          <span className="rounded border-b-2 border-warn bg-warn/10 px-2 py-0.5 font-medium text-ink underline decoration-warn decoration-2 underline-offset-4">
                            {testsCopy.dictationLegend.missing}
                          </span>
                          <span className="rounded border border-bad/40 bg-bad/10 px-2 py-0.5 font-medium text-bad">
                            {testsCopy.dictationLegend.wrong}
                          </span>
                          <span className="rounded bg-mist px-2 py-0.5 font-medium text-ink-soft line-through decoration-bad decoration-2">
                            {testsCopy.dictationLegend.extra}
                          </span>
                        </div>

                        <div
                          lang="en"
                          className="flex flex-wrap items-center gap-1.5 text-lg leading-[2.2]"
                        >
                          {itemResult.tokens.map((token, tIdx) => {
                            if (token.status === "correct") {
                              return (
                                <span
                                  key={`${item.id}-t-${tIdx}`}
                                  className="rounded-lg border border-good/30 bg-good/10 px-2 py-0.5 font-medium text-good"
                                >
                                  {token.text}
                                </span>
                              );
                            }

                            const err = itemResult.errors[token.errorIndex];
                            if (!err) return null;
                            const isPlayingErr = playing === err.id;
                            const kindLabel = testsCopy.dictationErrorKinds[token.kind];
                            const wordForAria = token.expected ?? token.actual ?? "";

                            const tokenClass =
                              token.status === "missing"
                                ? "border-b-2 border-warn bg-warn/10 text-ink underline decoration-warn decoration-2 underline-offset-4"
                                : token.status === "wrong"
                                  ? "border border-bad/40 bg-bad/10 text-bad"
                                  : "bg-mist text-ink-soft line-through decoration-bad decoration-2";

                            return (
                              <button
                                key={err.id}
                                type="button"
                                aria-pressed={isPlayingErr}
                                aria-label={testsCopy.dictationPlayErrorAria(kindLabel, wordForAria)}
                                onClick={() => handlePlayError(item.id, err)}
                                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${tokenClass} ${
                                  isPlayingErr ? "ring-2 ring-azure" : ""
                                }`}
                              >
                                {token.status === "wrong" ? (
                                  <>
                                    <span className="line-through opacity-70">{token.actual}</span>
                                    <span aria-hidden>→</span>
                                    <span>{token.expected}</span>
                                  </>
                                ) : token.status === "missing" ? (
                                  <span>{token.expected}</span>
                                ) : (
                                  <span>{token.actual}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {itemResult.errors.length > 0 ? (
                        <ul className="flex flex-col gap-2">
                          {itemResult.errors.map((err) => {
                            const isPlayingErr = playing === err.id;
                            const kindLabel = testsCopy.dictationErrorKinds[err.kind];
                            const wordForAria = err.expected ?? err.actual ?? "";
                            const isWarningKind =
                              err.kind === "missing-function-word" || err.kind === "missing-word";

                            return (
                              <li
                                key={err.id}
                                className="flex flex-col gap-2 rounded-xl border border-ink/10 bg-mist/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="flex flex-col gap-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${errorBadgeClass(err.kind)}`}
                                    >
                                      {isWarningKind ? (
                                        <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                                      ) : (
                                        <XCircle aria-hidden className="size-3.5 shrink-0" />
                                      )}
                                      {kindLabel}
                                    </span>

                                    <span lang="en" className="text-sm font-semibold text-ink">
                                      {err.expected && err.actual
                                        ? `${err.actual} → ${err.expected}`
                                        : (err.expected ?? err.actual ?? "")}
                                    </span>
                                  </div>
                                  <p className="text-sm text-ink-soft">{err.explanation}</p>
                                </div>

                                <button
                                  type="button"
                                  aria-pressed={isPlayingErr}
                                  aria-label={testsCopy.dictationPlayErrorAria(kindLabel, wordForAria)}
                                  onClick={() => handlePlayError(item.id, err)}
                                  className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-transform active:scale-[0.98] motion-reduce:active:scale-100 ${
                                    isPlayingErr
                                      ? "bg-azure text-white"
                                      : "border border-ink/15 bg-white text-ink hover:bg-azure/15"
                                  }`}
                                >
                                  {isPlayingErr ? (
                                    <Square aria-hidden className="size-4 shrink-0" />
                                  ) : (
                                    <Volume2 aria-hidden className="size-4 shrink-0" />
                                  )}
                                  <span>
                                    {isPlayingErr
                                      ? testsCopy.dictationStopError
                                      : testsCopy.dictationPlayError}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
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
                  {testsCopy.dictationTypedCount(typedCount, items.length)}
                </p>
                <Button
                  tone="blue"
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="w-full sm:w-auto"
                >
                  {submitting ? testsCopy.submitting : testsCopy.dictationCheck}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
