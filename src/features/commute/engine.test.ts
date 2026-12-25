import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMMUTE_GAPS,
  COMMUTE_SPEEDS,
  computeCommuteSharePercent,
  createGapScheduler,
  decideSentenceStep,
  findSegmentIndexAt,
} from "./engine";
import type { CommuteSegment } from "./playlist";

const SEGMENTS: CommuteSegment[] = [
  { id: "s1", startMs: 1000, endMs: 4000, text: "First sentence.", vi: "Câu 1." },
  { id: "s2", startMs: 4200, endMs: 7500, text: "Second sentence.", vi: "Câu 2." },
];

describe("commute engine", () => {
  it("exposes expected gap and speed presets", () => {
    expect(COMMUTE_GAPS).toEqual([0, 1500, 3000, 5000]);
    expect(COMMUTE_SPEEDS).toEqual([0.75, 0.9, 1, 1.15]);
  });

  it("finds active segment index at a given timestamp", () => {
    expect(findSegmentIndexAt([], 1500)).toBe(-1);
    expect(findSegmentIndexAt(SEGMENTS, 500)).toBe(-1);
    expect(findSegmentIndexAt(SEGMENTS, 1000)).toBe(0);
    expect(findSegmentIndexAt(SEGMENTS, 3999)).toBe(0);
    expect(findSegmentIndexAt(SEGMENTS, 4100)).toBe(0);
    expect(findSegmentIndexAt(SEGMENTS, 4200)).toBe(1);
    expect(findSegmentIndexAt(SEGMENTS, 9000)).toBe(1);
  });

  it("continues when still inside the current sentence", () => {
    const decision = decideSentenceStep({
      segments: SEGMENTS,
      activeSegmentIndex: 0,
      repeatCountForSegment: 0,
      currentTimeMs: 2500,
      repeatTwice: true,
      gapMs: 3000,
      isClip: false,
    });
    expect(decision).toEqual({ action: "continue" });
  });

  it("repeats a sentence once when repeatTwice is enabled", () => {
    const decision = decideSentenceStep({
      segments: SEGMENTS,
      activeSegmentIndex: 0,
      repeatCountForSegment: 0,
      currentTimeMs: 3960,
      repeatTwice: true,
      gapMs: 1500,
      isClip: false,
    });
    expect(decision).toEqual({
      action: "repeat",
      segmentIndex: 0,
      seekToMs: 1000,
      gapMs: 1500,
      nextRepeatCount: 1,
    });
  });

  it("pauses for gap before advancing to next sentence after repeat finishes", () => {
    const decision = decideSentenceStep({
      segments: SEGMENTS,
      activeSegmentIndex: 0,
      repeatCountForSegment: 1,
      currentTimeMs: 4000,
      repeatTwice: true,
      gapMs: 3000,
      isClip: false,
    });
    expect(decision).toEqual({
      action: "pause-gap",
      nextSegmentIndex: 1,
      seekToMs: 4200,
      gapMs: 3000,
    });
  });

  it("continues smoothly to next sentence when gap is 0 and repeat is done", () => {
    const decision = decideSentenceStep({
      segments: SEGMENTS,
      activeSegmentIndex: 0,
      repeatCountForSegment: 1,
      currentTimeMs: 4000,
      repeatTwice: true,
      gapMs: 0,
      isClip: false,
    });
    expect(decision).toEqual({ action: "continue" });
  });

  it("advances track at the end of a single-sentence clip", () => {
    const clipSeg = [SEGMENTS[0]];
    const firstEnd = decideSentenceStep({
      segments: clipSeg,
      activeSegmentIndex: 0,
      repeatCountForSegment: 0,
      currentTimeMs: 3980,
      repeatTwice: false,
      gapMs: 0,
      isClip: true,
    });
    expect(firstEnd).toEqual({ action: "advance-track", gapMs: 0 });

    const withGap = decideSentenceStep({
      segments: clipSeg,
      activeSegmentIndex: 0,
      repeatCountForSegment: 1,
      currentTimeMs: 3980,
      repeatTwice: true,
      gapMs: 5000,
      isClip: true,
    });
    expect(withGap).toEqual({ action: "advance-track", gapMs: 5000 });
  });

  it("computes commute share percent safely", () => {
    expect(computeCommuteSharePercent(12, 30)).toBe(40);
    expect(computeCommuteSharePercent(0, 30)).toBe(0);
    expect(computeCommuteSharePercent(10, 0)).toBeNull();
    expect(computeCommuteSharePercent(40, 30)).toBe(100);
  });

  describe("createGapScheduler", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("fires callback after configured gap duration", () => {
      vi.useFakeTimers();
      const scheduler = createGapScheduler();
      const resume = vi.fn();

      scheduler.schedule(3000, resume);
      expect(scheduler.isActive()).toBe(true);

      vi.advanceTimersByTime(2999);
      expect(resume).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(resume).toHaveBeenCalledTimes(1);
      expect(scheduler.isActive()).toBe(false);
    });

    it("cancels pending gap timer on pause, track change, or unmount without resuming playback", () => {
      vi.useFakeTimers();
      const scheduler = createGapScheduler();
      const resume = vi.fn();

      scheduler.schedule(5000, resume);
      expect(scheduler.isActive()).toBe(true);

      vi.advanceTimersByTime(1500);
      scheduler.cancel();
      expect(scheduler.isActive()).toBe(false);

      vi.advanceTimersByTime(10_000);
      expect(resume).not.toHaveBeenCalled();
    });

    it("replaces previous timer when rescheduled", () => {
      vi.useFakeTimers();
      const scheduler = createGapScheduler();
      const first = vi.fn();
      const second = vi.fn();

      scheduler.schedule(1500, first);
      vi.advanceTimersByTime(1000);
      scheduler.schedule(3000, second);

      vi.advanceTimersByTime(1000);
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2000);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });
  });
});
