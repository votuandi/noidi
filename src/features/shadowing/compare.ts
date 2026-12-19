import type { WordScore } from "../../lib/scoring/types";
import type { ReferenceWordLike } from "../scoring/feedback";

export type CompareOrder = "ref-first" | "user-first";
export type CompareSourceKey = "latest" | "first" | "best";

export interface AudioRange {
  startMs: number;
  endMs: number;
}

export interface CompareStep {
  track: "ref" | "user";
  range: AudioRange;
}

export type WordCompareNotice = "omission" | "insertion" | "missing_user_timing" | null;

export interface WordCompareResolution {
  steps: CompareStep[];
  notice: WordCompareNotice;
  refRange: AudioRange | null;
  userRange: AudioRange | null;
}

export const WORD_PADDING_MS = 40;

function normalizeRange(range: AudioRange | null | undefined): AudioRange | null {
  if (!range) return null;
  if (!Number.isFinite(range.startMs) || !Number.isFinite(range.endMs)) return null;
  const startMs = Math.max(0, Math.round(range.startMs));
  const endMs = Math.round(range.endMs);
  if (endMs <= startMs) return null;
  return { startMs, endMs };
}

function orderSteps(
  order: CompareOrder,
  refStep: CompareStep | null,
  userStep: CompareStep | null,
): CompareStep[] {
  const ordered = order === "ref-first" ? [refStep, userStep] : [userStep, refStep];
  return ordered.filter((step): step is CompareStep => step !== null);
}

export function resolveSentenceCompareSteps(
  order: CompareOrder,
  refRange: AudioRange | null,
  userDurationMs: number | null,
): CompareStep[] {
  const validRef = normalizeRange(refRange);
  const validUser =
    userDurationMs !== null && Number.isFinite(userDurationMs) && userDurationMs > 0
      ? { startMs: 0, endMs: Math.round(userDurationMs) }
      : null;

  return orderSteps(
    order,
    validRef ? { track: "ref", range: validRef } : null,
    validUser ? { track: "user", range: validUser } : null,
  );
}

export function resolveWordCompareSteps(
  order: CompareOrder,
  word: WordScore,
  refWord: ReferenceWordLike | null,
): WordCompareResolution {
  const refRange =
    refWord && Number.isFinite(refWord.s) && Number.isFinite(refWord.e) && refWord.e > refWord.s
      ? {
          startMs: Math.max(0, Math.round(refWord.s - WORD_PADDING_MS)),
          endMs: Math.round(refWord.e + WORD_PADDING_MS),
        }
      : null;

  const userRange =
    word.startMs !== null &&
    word.endMs !== null &&
    Number.isFinite(word.startMs) &&
    Number.isFinite(word.endMs) &&
    word.endMs > word.startMs
      ? {
          startMs: Math.max(0, Math.round(word.startMs)),
          endMs: Math.round(word.endMs),
        }
      : null;

  if (word.errorType === "omission") {
    return {
      steps: refRange ? [{ track: "ref", range: refRange }] : [],
      notice: "omission",
      refRange,
      userRange: null,
    };
  }

  if (word.errorType === "insertion") {
    return {
      steps: userRange ? [{ track: "user", range: userRange }] : [],
      notice: "insertion",
      refRange: null,
      userRange,
    };
  }

  if (!userRange) {
    return {
      steps: refRange ? [{ track: "ref", range: refRange }] : [],
      notice: "missing_user_timing",
      refRange,
      userRange: null,
    };
  }

  return {
    steps: orderSteps(
      order,
      refRange ? { track: "ref", range: refRange } : null,
      { track: "user", range: userRange },
    ),
    notice: null,
    refRange,
    userRange,
  };
}

export function formatDurationSec(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "--";
  return `${(ms / 1000).toFixed(1)}s`;
}
