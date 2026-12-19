import { describe, expect, it } from "vitest";
import type { WordScore } from "../../lib/scoring/types";
import {
  formatDurationSec,
  resolveSentenceCompareSteps,
  resolveWordCompareSteps,
} from "./compare";

function makeWord(overrides: Partial<WordScore> = {}): WordScore {
  return {
    index: 0,
    word: "Could",
    score: 82,
    errorType: "none",
    startMs: 120,
    endMs: 420,
    phonemes: [],
    ...overrides,
  };
}

function makeRefWord(t: string, s: number, e: number) {
  return { t, s, e, stress: false, weak: false, linkNext: false };
}

describe("shadowing/compare", () => {
  it("resolveSentenceCompareSteps sắp xếp đúng theo ref-first và user-first", () => {
    const refRange = { startMs: 1000, endMs: 3400 };
    expect(resolveSentenceCompareSteps("ref-first", refRange, 2600)).toEqual([
      { track: "ref", range: { startMs: 1000, endMs: 3400 } },
      { track: "user", range: { startMs: 0, endMs: 2600 } },
    ]);

    expect(resolveSentenceCompareSteps("user-first", refRange, 2600)).toEqual([
      { track: "user", range: { startMs: 0, endMs: 2600 } },
      { track: "ref", range: { startMs: 1000, endMs: 3400 } },
    ]);

    expect(resolveSentenceCompareSteps("ref-first", null, 2000)).toEqual([
      { track: "user", range: { startMs: 0, endMs: 2000 } },
    ]);
  });

  it("resolveWordCompareSteps đệm ±40ms cho từ gốc (kẹp >= 0) và giữ nguyên timestamp người học", () => {
    const res = resolveWordCompareSteps(
      "ref-first",
      makeWord({ startMs: 150, endMs: 460 }),
      makeRefWord("Could", 20, 320),
    );
    expect(res.notice).toBeNull();
    expect(res.refRange).toEqual({ startMs: 0, endMs: 360 });
    expect(res.userRange).toEqual({ startMs: 150, endMs: 460 });
    expect(res.steps).toEqual([
      { track: "ref", range: { startMs: 0, endMs: 360 } },
      { track: "user", range: { startMs: 150, endMs: 460 } },
    ]);

    const reversed = resolveWordCompareSteps(
      "user-first",
      makeWord({ startMs: 150, endMs: 460 }),
      makeRefWord("Could", 500, 800),
    );
    expect(reversed.steps).toEqual([
      { track: "user", range: { startMs: 150, endMs: 460 } },
      { track: "ref", range: { startMs: 460, endMs: 840 } },
    ]);
  });

  it("resolveWordCompareSteps xử lý omission, insertion và thiếu timestamp người học", () => {
    const omission = resolveWordCompareSteps(
      "ref-first",
      makeWord({ errorType: "omission", startMs: null, endMs: null }),
      makeRefWord("send", 1200, 1500),
    );
    expect(omission.notice).toBe("omission");
    expect(omission.steps).toEqual([{ track: "ref", range: { startMs: 1160, endMs: 1540 } }]);
    expect(omission.userRange).toBeNull();

    const insertion = resolveWordCompareSteps(
      "ref-first",
      makeWord({ word: "uh", errorType: "insertion", startMs: 500, endMs: 700 }),
      null,
    );
    expect(insertion.notice).toBe("insertion");
    expect(insertion.steps).toEqual([{ track: "user", range: { startMs: 500, endMs: 700 } }]);
    expect(insertion.refRange).toBeNull();

    const missingTiming = resolveWordCompareSteps(
      "ref-first",
      makeWord({ startMs: null, endMs: null }),
      makeRefWord("you", 400, 600),
    );
    expect(missingTiming.notice).toBe("missing_user_timing");
    expect(missingTiming.steps).toEqual([{ track: "ref", range: { startMs: 360, endMs: 640 } }]);
  });

  it("formatDurationSec định dạng giây 1 chữ số thập phân và -- khi null/không hợp lệ", () => {
    expect(formatDurationSec(2400)).toBe("2.4s");
    expect(formatDurationSec(0)).toBe("0.0s");
    expect(formatDurationSec(null)).toBe("--");
    expect(formatDurationSec(-10)).toBe("--");
  });
});
