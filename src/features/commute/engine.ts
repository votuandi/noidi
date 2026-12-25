import type { CommuteSegment } from "./playlist";

export const COMMUTE_GAPS = [0, 1500, 3000, 5000] as const;
export type CommuteGapMs = (typeof COMMUTE_GAPS)[number];

export const COMMUTE_SPEEDS = [0.75, 0.9, 1, 1.15] as const;
export type CommuteSpeed = (typeof COMMUTE_SPEEDS)[number];

const END_EPSILON_MS = 60;

export type SentenceStepInput = {
  segments: readonly CommuteSegment[];
  activeSegmentIndex: number;
  repeatCountForSegment: number;
  currentTimeMs: number;
  repeatTwice: boolean;
  gapMs: CommuteGapMs;
  isClip: boolean;
};

export type SentenceStepDecision =
  | { action: "continue" }
  | {
      action: "repeat";
      segmentIndex: number;
      seekToMs: number;
      gapMs: CommuteGapMs;
      nextRepeatCount: number;
    }
  | {
      action: "pause-gap";
      nextSegmentIndex: number;
      seekToMs: number;
      gapMs: CommuteGapMs;
    }
  | {
      action: "advance-track";
      gapMs: CommuteGapMs;
    };

export function findSegmentIndexAt(
  segments: readonly CommuteSegment[],
  timeMs: number,
): number {
  if (segments.length === 0) return -1;
  if (timeMs < segments[0].startMs) return -1;

  let matched = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (timeMs >= seg.startMs && timeMs < seg.endMs) {
      return i;
    }
    if (timeMs >= seg.startMs) {
      matched = i;
    }
  }
  return matched;
}

export function decideSentenceStep(input: SentenceStepInput): SentenceStepDecision {
  const { segments, repeatTwice, gapMs, isClip } = input;
  if (segments.length === 0) return { action: "continue" };

  const idx = Math.min(Math.max(0, input.activeSegmentIndex), segments.length - 1);
  const seg = segments[idx];

  if (input.currentTimeMs < seg.endMs - END_EPSILON_MS) {
    return { action: "continue" };
  }

  if (repeatTwice && input.repeatCountForSegment < 1) {
    return {
      action: "repeat",
      segmentIndex: idx,
      seekToMs: seg.startMs,
      gapMs,
      nextRepeatCount: input.repeatCountForSegment + 1,
    };
  }

  const isLastSegment = idx >= segments.length - 1;
  if (isLastSegment) {
    if (isClip || gapMs > 0 || repeatTwice) {
      return { action: "advance-track", gapMs };
    }
    return { action: "continue" };
  }

  const nextSeg = segments[idx + 1];
  if (gapMs > 0) {
    return {
      action: "pause-gap",
      nextSegmentIndex: idx + 1,
      seekToMs: nextSeg.startMs,
      gapMs,
    };
  }

  return { action: "continue" };
}

export function computeCommuteSharePercent(
  commuteMinutes: number,
  totalMinutes: number,
): number | null {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return null;
  if (!Number.isFinite(commuteMinutes) || commuteMinutes <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((commuteMinutes / totalMinutes) * 100)));
}

export type GapScheduler = {
  schedule: (delayMs: number, onComplete: () => void) => void;
  cancel: () => void;
  isActive: () => boolean;
};

export function createGapScheduler(): GapScheduler {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule(delayMs, onComplete) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      timer = setTimeout(() => {
        timer = null;
        onComplete();
      }, Math.max(0, delayMs));
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    isActive() {
      return timer !== null;
    },
  };
}
