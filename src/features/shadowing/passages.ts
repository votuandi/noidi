import type { PlayerSegment } from "@/features/player/controls";
import type {
  AssessmentResult,
  ShadowFullComparison,
  ShadowFullHistory,
  WordScore,
} from "@/lib/scoring/types";

export type { ShadowFullComparison, ShadowFullHistory };

export type ShadowSpeed = 0.75 | 0.9 | 1;
export const SHADOW_SPEEDS: readonly ShadowSpeed[] = [0.75, 0.9, 1];
export const SHADOW_PASSAGE_MIN_MS = 15_000;
export const SHADOW_PASSAGE_MAX_MS = 30_000;
export const SHADOW_PASS_SCORE = 75;
export const PEEK_DURATION_MS = 3_000;

const SHADOW_PASSAGE_TARGET_MS = (SHADOW_PASSAGE_MIN_MS + SHADOW_PASSAGE_MAX_MS) / 2;

export interface ShadowPassage {
  index: number;
  segmentIds: string[];
  segments: PlayerSegment[];
  startMs: number;
  endMs: number;
  durationMs: number;
  text: string;
}

export interface SentenceAssessment {
  segmentId: string;
  speakerLabel: string;
  text: string;
  vi: string | null;
  startMs: number;
  endMs: number;
  score: number;
  words: WordScore[];
  omissionCount: number;
  mispronunciationCount: number;
  insertionCount: number;
}

function groupDurationMs(group: readonly PlayerSegment[]): number {
  if (group.length === 0) return 0;
  return Math.max(0, group[group.length - 1].endMs - group[0].startMs);
}

function buildPassage(segments: readonly PlayerSegment[], index: number): ShadowPassage {
  const startMs = segments[0]?.startMs ?? 0;
  const endMs = segments[segments.length - 1]?.endMs ?? startMs;
  return {
    index,
    segmentIds: segments.map((s) => s.id),
    segments: [...segments],
    startMs,
    endMs,
    durationMs: Math.max(0, endMs - startMs),
    text: segments
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join(" "),
  };
}

export function autoBuildShadowPassages(segments: readonly PlayerSegment[]): ShadowPassage[] {
  if (segments.length === 0) return [];

  const groups: PlayerSegment[][] = [];
  let i = 0;

  while (i < segments.length) {
    const group: PlayerSegment[] = [segments[i]];
    i += 1;

    while (i < segments.length) {
      const next = segments[i];
      const curDur = groupDurationMs(group);
      const nextDur = Math.max(0, next.endMs - group[0].startMs);

      if (curDur >= SHADOW_PASSAGE_MAX_MS) {
        break;
      }

      if (curDur < SHADOW_PASSAGE_MIN_MS) {
        if (nextDur <= SHADOW_PASSAGE_MAX_MS) {
          group.push(next);
          i += 1;
          continue;
        }
        // Adding next exceeds 30s; keep current short group separate so a long single sentence stays intact.
        break;
      }

      // curDur is already within [15s, 30s]
      if (nextDur > SHADOW_PASSAGE_MAX_MS) {
        break;
      }

      if (Math.abs(nextDur - SHADOW_PASSAGE_TARGET_MS) <= Math.abs(curDur - SHADOW_PASSAGE_TARGET_MS)) {
        group.push(next);
        i += 1;
      } else {
        break;
      }
    }

    groups.push(group);
  }

  // Rebalance the last passage if it is shorter than 15s and there are at least 2 passages.
  if (groups.length >= 2) {
    const last = groups[groups.length - 1];
    const prev = groups[groups.length - 2];

    if (groupDurationMs(last) < SHADOW_PASSAGE_MIN_MS) {
      const mergedDur = Math.max(0, last[last.length - 1].endMs - prev[0].startMs);
      if (mergedDur <= SHADOW_PASSAGE_MAX_MS) {
        prev.push(...last);
        groups.pop();
      } else if (prev.length >= 2) {
        const candidatePrev = prev.slice(0, -1);
        const candidateLast = [prev[prev.length - 1], ...last];
        const prevDur = groupDurationMs(candidatePrev);
        const lastDur = groupDurationMs(candidateLast);
        if (
          prevDur >= SHADOW_PASSAGE_MIN_MS &&
          prevDur <= SHADOW_PASSAGE_MAX_MS &&
          lastDur >= SHADOW_PASSAGE_MIN_MS &&
          lastDur <= SHADOW_PASSAGE_MAX_MS
        ) {
          groups[groups.length - 2] = candidatePrev;
          groups[groups.length - 1] = candidateLast;
        }
      }
    }
  }

  return groups.map((group, idx) => buildPassage(group, idx));
}

export function validateShadowPassageIds(
  segments: readonly PlayerSegment[],
  customIds: unknown,
): string[][] | null {
  if (segments.length === 0 || !Array.isArray(customIds) || customIds.length === 0) {
    return null;
  }

  const expected = segments.map((s) => s.id);
  const cleaned: string[][] = [];
  const flat: string[] = [];

  for (const group of customIds) {
    if (!Array.isArray(group) || group.length === 0) return null;
    const ids: string[] = [];
    for (const item of group) {
      if (typeof item !== "string" || !item) return null;
      ids.push(item);
      flat.push(item);
    }
    cleaned.push(ids);
  }

  if (flat.length !== expected.length) return null;
  for (let i = 0; i < expected.length; i += 1) {
    if (flat[i] !== expected[i]) return null;
  }

  return cleaned;
}

export function resolveShadowPassages(
  segments: readonly PlayerSegment[],
  customIds?: unknown,
): ShadowPassage[] {
  const valid = validateShadowPassageIds(segments, customIds);
  if (!valid) {
    return autoBuildShadowPassages(segments);
  }

  const byId = new Map(segments.map((s) => [s.id, s]));
  return valid.map((ids, idx) =>
    buildPassage(
      ids.map((id) => byId.get(id)!),
      idx,
    ),
  );
}

export function movePassageBoundary(
  passages: readonly ShadowPassage[],
  boundaryIndex: number,
  direction: "push_down" | "pull_up",
): ShadowPassage[] {
  if (boundaryIndex < 0 || boundaryIndex >= passages.length - 1) {
    return [...passages];
  }

  const upper = passages[boundaryIndex];
  const lower = passages[boundaryIndex + 1];

  if (direction === "push_down") {
    if (upper.segments.length < 2) return [...passages];
    const moved = upper.segments[upper.segments.length - 1];
    const nextUpper = buildPassage(upper.segments.slice(0, -1), boundaryIndex);
    const nextLower = buildPassage([moved, ...lower.segments], boundaryIndex + 1);
    return passages.map((p, idx) =>
      idx === boundaryIndex ? nextUpper : idx === boundaryIndex + 1 ? nextLower : p,
    );
  }

  if (lower.segments.length < 2) return [...passages];
  const moved = lower.segments[0];
  const nextUpper = buildPassage([...upper.segments, moved], boundaryIndex);
  const nextLower = buildPassage(lower.segments.slice(1), boundaryIndex + 1);
  return passages.map((p, idx) =>
    idx === boundaryIndex ? nextUpper : idx === boundaryIndex + 1 ? nextLower : p,
  );
}

export function passageDurationStatus(durationMs: number): "ok" | "short" | "long" {
  if (durationMs < SHADOW_PASSAGE_MIN_MS) return "short";
  if (durationMs > SHADOW_PASSAGE_MAX_MS) return "long";
  return "ok";
}

function normalizeWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9']+/g, "")
    .replace(/^'+|'+$/g, "");
}

function segmentExpectedTokens(segment: PlayerSegment): string[] {
  const fromWords = segment.words
    .map((w) => normalizeWord(w.t))
    .filter(Boolean);
  if (fromWords.length > 0) return fromWords;
  return segment.text
    .split(/\s+/)
    .map((w) => normalizeWord(w))
    .filter(Boolean);
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function splitPassageAssessmentBySentence(
  segments: readonly PlayerSegment[],
  result: AssessmentResult,
): SentenceAssessment[] {
  if (segments.length === 0) return [];

  const allWords = result.words ?? [];
  let cursor = 0;
  const buckets: WordScore[][] = segments.map(() => []);

  for (let sIdx = 0; sIdx < segments.length; sIdx += 1) {
    const expected = segmentExpectedTokens(segments[sIdx]);
    const bucket = buckets[sIdx];

    for (let tIdx = 0; tIdx < expected.length; tIdx += 1) {
      while (cursor < allWords.length && allWords[cursor].errorType === "insertion") {
        bucket.push(allWords[cursor]);
        cursor += 1;
      }
      if (cursor >= allWords.length) break;

      const curWord = allWords[cursor];
      const curNorm = normalizeWord(curWord.word);
      const expNorm = expected[tIdx];

      if (curNorm === expNorm) {
        bucket.push(curWord);
        cursor += 1;
        continue;
      }

      // If current assessed word actually matches the next expected token in this sentence,
      // skip this expected slot (scorer omitted it without an explicit omission entry).
      const nextExp = expected[tIdx + 1];
      if (nextExp && curNorm === nextExp) {
        continue;
      }

      bucket.push(curWord);
      cursor += 1;
    }

    // Consume trailing insertions belonging to this sentence before moving to the next.
    while (cursor < allWords.length && allWords[cursor].errorType === "insertion") {
      bucket.push(allWords[cursor]);
      cursor += 1;
    }
  }

  // Attach any remaining words to the last sentence so nothing is silently dropped.
  if (cursor < allWords.length) {
    buckets[buckets.length - 1].push(...allWords.slice(cursor));
  }

  return segments.map((segment, idx) => {
    const words = buckets[idx];
    let omissionCount = 0;
    let mispronunciationCount = 0;
    let insertionCount = 0;
    let scoreSum = 0;
    let nonInsertionCount = 0;

    for (const w of words) {
      if (w.errorType === "insertion") {
        insertionCount += 1;
        continue;
      }
      if (w.errorType === "omission") {
        omissionCount += 1;
        nonInsertionCount += 1;
        continue;
      }
      if (w.errorType === "mispronunciation") {
        mispronunciationCount += 1;
      }
      nonInsertionCount += 1;
      scoreSum += Math.max(0, Math.min(100, w.score ?? 0));
    }

    const score = nonInsertionCount > 0 ? clampScore(scoreSum / nonInsertionCount) : 0;

    return {
      segmentId: segment.id,
      speakerLabel: segment.speakerLabel,
      text: segment.text,
      vi: segment.vi,
      startMs: segment.startMs,
      endMs: segment.endMs,
      score,
      words,
      omissionCount,
      mispronunciationCount,
      insertionCount,
    };
  });
}

export function nextRecommendedSpeed(
  current: ShadowSpeed,
  overallScore: number,
): ShadowSpeed | null {
  if (overallScore < SHADOW_PASS_SCORE) return null;
  if (current === 0.75) return 0.9;
  if (current === 0.9) return 1;
  return null;
}

export function formatPassageTime(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export interface ShadowBlindAccessInput {
  speakerLocked: boolean;
  mode: "learner" | "preview";
  requirePass: boolean;
  hasPassedShadowText: boolean;
}

export interface ShadowBlindAccessResult {
  allowed: boolean;
  reason: "speaker" | "need_shadow_text" | null;
}

export function canAccessShadowBlind(
  input: ShadowBlindAccessInput,
): ShadowBlindAccessResult {
  if (input.speakerLocked) {
    return { allowed: false, reason: "speaker" };
  }
  if (input.mode === "learner" && input.requirePass && !input.hasPassedShadowText) {
    return { allowed: false, reason: "need_shadow_text" };
  }
  return { allowed: true, reason: null };
}

function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function buildShadowFullHistory(
  scoresOldestFirst: readonly number[],
): ShadowFullHistory | null {
  const valid = scoresOldestFirst.filter((s) => Number.isFinite(s));
  if (valid.length === 0) return null;
  const firstScore = round1(valid[0]);
  const bestScore = round1(Math.max(...valid));
  const latestScore = round1(valid[valid.length - 1]);
  return {
    firstScore,
    bestScore,
    latestScore,
    attemptCount: valid.length,
  };
}

export function summarizeShadowFullComparison(
  history: ShadowFullHistory | null,
  currentOverall: number,
): ShadowFullComparison {
  const current = round1(currentOverall);
  if (!history) {
    return {
      firstScore: current,
      bestScore: current,
      previousBestScore: null,
      attemptCount: 1,
      deltaFromFirst: 0,
      deltaFromBest: 0,
      isNewBest: false,
    };
  }

  const firstScore = round1(history.firstScore);
  const previousBestScore = round1(history.bestScore);
  const bestScore = Math.max(previousBestScore, current);

  return {
    firstScore,
    bestScore,
    previousBestScore,
    attemptCount: history.attemptCount + 1,
    deltaFromFirst: round1(current - firstScore),
    deltaFromBest: round1(current - previousBestScore),
    isNewBest: current > previousBestScore,
  };
}
