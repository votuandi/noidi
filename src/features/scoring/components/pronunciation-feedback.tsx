"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Check,
  Minus,
  Plus,
  Square,
  TrendingDown,
  TrendingUp,
  Volume2,
  X,
} from "lucide-react";
import { shadowingCopy } from "../../../content/shadowing";
import type { LevelThreshold, ThresholdLevelKey } from "../../../lib/scoring/thresholds";
import type { AssessmentResult } from "../../../lib/scoring/types";
import { useClipPlayer } from "../../vocab/use-clip-player";
import {
  classifyPhonemeByThreshold,
  classifyWordByThreshold,
  formatScoreDelta,
  formatWordIpa,
  matchReferenceWords,
  selectPriorityErrors,
  type PhonemeVisualStatus,
  type ReferenceWordLike,
  type WordVisualStatus,
} from "../feedback";
import { ErrorRuleTips } from "./error-rule-tips";

const copy = shadowingCopy.repeat;
const fbCopy = shadowingCopy.repeat.feedback;

export interface PronunciationFeedbackProps {
  result: AssessmentResult;
  threshold: LevelThreshold;
  levelKey: ThresholdLevelKey;
  previousScore?: number | null;
  referenceAudioUrl?: string | null;
  referenceWords?: readonly ReferenceWordLike[];
  userAudioUrl?: string | null;
  passScore?: number;
  headerRight?: ReactNode;
  initialSelectedIndex?: number | null;
  onRetrySentence?: () => void;
}

function WordStatusIcon({ status }: { status: WordVisualStatus }) {
  switch (status) {
    case "good":
      return <Check className="size-4 shrink-0" aria-hidden />;
    case "warn":
      return <AlertTriangle className="size-4 shrink-0" aria-hidden />;
    case "bad":
      return <X className="size-4 shrink-0" aria-hidden />;
    case "omission":
      return <Minus className="size-4 shrink-0" aria-hidden />;
    case "insertion":
      return <Plus className="size-4 shrink-0" aria-hidden />;
  }
}

function PhonemeStatusIcon({ status }: { status: PhonemeVisualStatus }) {
  switch (status) {
    case "good":
      return <Check className="size-3.5 shrink-0" aria-hidden />;
    case "warn":
      return <AlertTriangle className="size-3.5 shrink-0" aria-hidden />;
    case "bad":
      return <X className="size-3.5 shrink-0" aria-hidden />;
  }
}

const WORD_CHIP_CLASS: Record<WordVisualStatus, string> = {
  good: "bg-good/10 text-good border-good/25 hover:brightness-95",
  warn: "bg-warn/10 text-warn border-warn/25 hover:brightness-95",
  bad: "bg-bad/10 text-bad border-bad/25 hover:brightness-95",
  omission:
    "bg-bad/10 text-bad border-transparent border-b-2 border-dashed border-b-bad hover:brightness-95",
  insertion: "bg-ink/5 text-ink-soft opacity-60 border-ink/15 hover:brightness-95",
};

const PHONEME_CHIP_CLASS: Record<PhonemeVisualStatus, string> = {
  good: "bg-good/10 text-good border-good/25",
  warn: "bg-warn/10 text-warn border-warn/25",
  bad: "bg-bad/10 text-bad border-bad/25",
};

export function PronunciationFeedback({
  result,
  threshold,
  levelKey,
  previousScore,
  referenceAudioUrl,
  referenceWords,
  userAudioUrl,
  passScore,
  headerRight,
  initialSelectedIndex = null,
  onRetrySentence,
}: PronunciationFeedbackProps) {
  const reduced = useReducedMotion() ?? false;
  const [selection, setSelection] = useState<{
    result: AssessmentResult;
    index: number;
  } | null>(() =>
    initialSelectedIndex !== null ? { result, index: initialSelectedIndex } : null,
  );

  const selectedIndex = selection?.result === result ? selection.index : null;

  const refAudioRef = useRef<HTMLAudioElement | null>(null);
  const userAudioRef = useRef<HTMLAudioElement | null>(null);
  const refPlayer = useClipPlayer(refAudioRef);
  const userPlayer = useClipPlayer(userAudioRef);

  const matchedRefWords = useMemo(
    () => matchReferenceWords(result.words, referenceWords ?? []),
    [result.words, referenceWords],
  );

  const priorityErrors = useMemo(
    () => selectPriorityErrors(result.words, threshold, matchedRefWords),
    [result.words, threshold, matchedRefWords],
  );

  const deltaInfo = useMemo(
    () => formatScoreDelta(result.overall, previousScore),
    [result.overall, previousScore],
  );

  const selectedWord = selectedIndex !== null ? (result.words[selectedIndex] ?? null) : null;
  const selectedRefWord = selectedIndex !== null ? (matchedRefWords[selectedIndex] ?? null) : null;
  const selectedStatus = selectedWord
    ? classifyWordByThreshold(selectedWord, threshold)
    : null;
  const selectedIpa = selectedWord ? formatWordIpa(selectedWord, selectedRefWord) : null;

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        refPlayer.stop();
        userPlayer.stop();
        setSelection(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, refPlayer, userPlayer]);

  useEffect(() => {
    refPlayer.stop();
    userPlayer.stop();
  }, [result, refPlayer, userPlayer]);

  function toggleWord(index: number) {
    refPlayer.stop();
    userPlayer.stop();
    setSelection((prev) =>
      prev?.result === result && prev.index === index ? null : { result, index },
    );
  }

  function selectWord(index: number) {
    refPlayer.stop();
    userPlayer.stop();
    setSelection({ result, index });
  }

  function closeDetail() {
    refPlayer.stop();
    userPlayer.stop();
    setSelection(null);
  }

  const canPlayReference = Boolean(
    referenceAudioUrl && selectedRefWord && selectedRefWord.e > selectedRefWord.s,
  );
  const canPlayUser = Boolean(
    userAudioUrl &&
      selectedWord &&
      selectedWord.errorType !== "omission" &&
      selectedWord.startMs !== null &&
      selectedWord.endMs !== null &&
      selectedWord.endMs > selectedWord.startMs,
  );

  function handlePlayReference() {
    if (!canPlayReference || !selectedRefWord) return;
    userPlayer.stop();
    refPlayer.play(`ref-${selectedIndex}`, {
      startMs: Math.max(0, selectedRefWord.s - 40),
      endMs: selectedRefWord.e + 40,
    });
  }

  function handlePlayUser() {
    if (!canPlayUser || !selectedWord || selectedWord.startMs === null || selectedWord.endMs === null) {
      return;
    }
    refPlayer.stop();
    userPlayer.play(`user-${selectedIndex}`, {
      startMs: Math.max(0, selectedWord.startMs),
      endMs: Math.max(selectedWord.startMs + 80, selectedWord.endMs),
    });
  }

  const isPlayingRef = refPlayer.playing !== null;
  const isPlayingUser = userPlayer.playing !== null;
  const levelLabel = fbCopy.levelNames[levelKey];
  const passed = passScore !== undefined ? result.overall >= passScore : null;

  return (
    <div className="flex flex-col gap-4">
      <audio
        ref={refAudioRef}
        src={referenceAudioUrl ?? undefined}
        preload="metadata"
        className="hidden"
      />
      <audio
        ref={userAudioRef}
        src={userAudioUrl ?? undefined}
        preload="metadata"
        className="hidden"
      />

      {/* Hàng 1: Điểm tổng to + chênh lệch + trạng thái đạt + ngưỡng */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-4xl font-extrabold tracking-tight tabular-nums text-ink">
              {copy.scoreValue(result.overall)}
            </span>

            {deltaInfo ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                  deltaInfo.direction === "up"
                    ? "bg-good/10 text-good"
                    : deltaInfo.direction === "down"
                      ? "bg-bad/10 text-bad"
                      : "bg-ink/10 text-ink-soft"
                }`}
              >
                {deltaInfo.direction === "up" ? (
                  <TrendingUp className="size-3.5" aria-hidden />
                ) : deltaInfo.direction === "down" ? (
                  <TrendingDown className="size-3.5" aria-hidden />
                ) : (
                  <Minus className="size-3.5" aria-hidden />
                )}
                {deltaInfo.label}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {passed !== null ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                  passed ? "bg-good/10 text-good" : "bg-warn/10 text-warn"
                }`}
              >
                {passed ? (
                  <Check className="size-3.5" aria-hidden />
                ) : (
                  <AlertTriangle className="size-3.5" aria-hidden />
                )}
                {passed ? copy.passLabel : `Dưới ${passScore} điểm — thử nói lại nhé`}
              </span>
            ) : null}
            <span className="font-medium text-ink-soft">
              {fbCopy.thresholdSummary(levelLabel, threshold.good, threshold.warn)}
            </span>
          </div>
        </div>

        {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
      </div>

      {/* Hàng 2: Dòng từ bấm được */}
      <div className="flex flex-col gap-2">
        <p className="text-xs text-ink-soft">{fbCopy.tapHint}</p>
        <div className="flex flex-wrap gap-2">
          {result.words.map((word, index) => {
            const status = classifyWordByThreshold(word, threshold);
            const statusLabel = fbCopy.wordStatusLabels[status];
            const isSelected = selectedIndex === index;
            return (
              <button
                key={`${word.index}-${index}-${word.word}`}
                type="button"
                aria-expanded={isSelected}
                onClick={() => toggleWord(index)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-base font-semibold transition active:scale-[0.98] motion-reduce:transform-none ${
                  WORD_CHIP_CLASS[status]
                } ${isSelected ? "ring-2 ring-azure ring-offset-1" : ""}`}
              >
                <WordStatusIcon status={status} />
                <span lang="en">{word.word}</span>
                <span className="sr-only">({statusLabel})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hàng 3: Thẻ chi tiết từ khi chạm */}
      <AnimatePresence initial={false}>
        {selectedWord && selectedStatus ? (
          <motion.div
            key={`detail-${selectedIndex}`}
            initial={{ opacity: 0, y: reduced ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -4 }}
            transition={
              reduced
                ? { duration: 0.12 }
                : { type: "spring", bounce: 0, duration: 0.25 }
            }
            className="rounded-2xl border border-ink/10 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-bold text-ink">
                    <span lang="en">{selectedWord.word}</span>
                  </h4>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${WORD_CHIP_CLASS[selectedStatus]}`}
                  >
                    <WordStatusIcon status={selectedStatus} />
                    {fbCopy.wordStatusLabels[selectedStatus]}
                  </span>
                  {selectedWord.score !== null ? (
                    <span className="text-xs font-semibold tabular-nums text-ink-soft">
                      {copy.scoreValue(selectedWord.score)}
                    </span>
                  ) : null}
                </div>

                {selectedIpa ? (
                  <p className="text-sm text-ink-soft">
                    <span className="font-medium">{fbCopy.ipaLabel}:</span>{" "}
                    <span className="font-mono text-sm text-ink">{selectedIpa}</span>
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={closeDetail}
                aria-label={fbCopy.closeDetail}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft transition hover:bg-mist hover:text-ink active:scale-[0.98] motion-reduce:transform-none"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {/* Danh sách âm vị */}
            <div className="mt-3 flex flex-col gap-1.5">
              <p className="text-xs font-semibold text-ink-soft">{fbCopy.phonemesLabel}</p>
              {selectedWord.phonemes.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedWord.phonemes.map((p, idx) => {
                    const pStatus = classifyPhonemeByThreshold(p.score, threshold);
                    const pLabel = fbCopy.phonemeStatusLabels[pStatus];
                    return (
                      <span
                        key={`${p.phoneme}-${idx}`}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${PHONEME_CHIP_CLASS[pStatus]}`}
                      >
                        <PhonemeStatusIcon status={pStatus} />
                        <span>/{p.phoneme}/</span>
                        {p.score !== null ? <span>{Math.round(p.score)}</span> : null}
                        <span className="sr-only">({pLabel})</span>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink-soft">{fbCopy.noPhonemes}</p>
              )}
            </div>

            {/* Nút nghe từ gốc & từ của mình */}
            {canPlayReference || canPlayUser ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {canPlayReference ? (
                  <button
                    type="button"
                    onClick={handlePlayReference}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-mist/60 px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-mist active:scale-[0.98] motion-reduce:transform-none"
                  >
                    {isPlayingRef ? (
                      <Square className="size-4 shrink-0" aria-hidden />
                    ) : (
                      <Volume2 className="size-4 shrink-0" aria-hidden />
                    )}
                    {isPlayingRef ? fbCopy.stopAudio : fbCopy.playReference}
                  </button>
                ) : null}

                {canPlayUser ? (
                  <button
                    type="button"
                    onClick={handlePlayUser}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-mist/50 active:scale-[0.98] motion-reduce:transform-none"
                  >
                    {isPlayingUser ? (
                      <Square className="size-4 shrink-0" aria-hidden />
                    ) : (
                      <Volume2 className="size-4 shrink-0" aria-hidden />
                    )}
                    {isPlayingUser ? fbCopy.stopAudio : fbCopy.playUser}
                  </button>
                ) : null}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Hàng 4: Khối tối đa 2 lỗi ưu tiên */}
      <div className="flex flex-col gap-2 border-t border-ink/10 pt-3">
        <h3 className="text-sm font-bold text-ink">{fbCopy.priorityTitle}</h3>
        {priorityErrors.length === 0 ? (
          <p className="inline-flex items-center gap-1.5 text-sm text-good">
            <Check className="size-4 shrink-0" aria-hidden />
            {fbCopy.noPriorityErrors}
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {priorityErrors.map((err, idx) => (
              <li key={`${err.kind}-${err.wordIndex}`}>
                <button
                  type="button"
                  onClick={() => selectWord(err.wordIndex)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-2xl border border-ink/10 bg-white px-3.5 py-2 text-left text-sm text-ink transition hover:border-azure/40 hover:bg-mist/30 active:scale-[0.99] motion-reduce:transform-none"
                >
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-bad/10 text-xs font-bold tabular-nums text-bad">
                    {idx + 1}
                  </span>
                  <span className="shrink-0 rounded-full bg-bad/10 px-2 py-0.5 text-xs font-bold text-bad">
                    {fbCopy.priorityKinds[err.kind]}
                  </span>
                  <span className="text-sm text-ink">{err.message}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Hàng 5: Mẹo sửa lỗi tiếng Việt (chỉ hiện khi có luật khớp) */}
      {result.matchedErrorRules && result.matchedErrorRules.length > 0 ? (
        <ErrorRuleTips
          key={
            result.attemptId ??
            `${result.referenceText}:${result.overall}:${result.latencyMs}:${result.audioSeconds}:${result.matchedErrorRules.map((r) => r.ruleId).join(",")}`
          }
          rules={result.matchedErrorRules}
          threshold={threshold}
          levelKey={levelKey}
          onRetrySentence={onRetrySentence}
        />
      ) : null}
    </div>
  );
}
