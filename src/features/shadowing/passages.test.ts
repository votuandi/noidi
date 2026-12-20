import { describe, expect, it } from "vitest";
import type { PlayerSegment } from "@/features/player/controls";
import type { AssessmentResult, WordScore } from "@/lib/scoring/types";
import {
  autoBuildShadowPassages,
  buildShadowFullHistory,
  canAccessShadowBlind,
  formatPassageTime,
  movePassageBoundary,
  nextRecommendedSpeed,
  passageDurationStatus,
  PEEK_DURATION_MS,
  resolveShadowPassages,
  SHADOW_PASS_SCORE,
  splitPassageAssessmentBySentence,
  summarizeShadowFullComparison,
  validateShadowPassageIds,
} from "./passages";

function makeSegment(id: string, startMs: number, endMs: number, text = "Hello world"): PlayerSegment {
  const words = text.split(/\s+/).map((t, idx) => ({
    t,
    s: startMs + idx * 300,
    e: startMs + (idx + 1) * 300,
    stress: false,
    weak: false,
    linkNext: false,
  }));
  return {
    id,
    speaker: "A",
    speakerLabel: "Lan",
    startMs,
    endMs,
    text,
    vi: "Xin chào",
    words,
  };
}

function makeWord(
  index: number,
  word: string,
  score: number | null,
  errorType: WordScore["errorType"] = "none",
): WordScore {
  return {
    index,
    word,
    score,
    errorType,
    startMs: index * 200,
    endMs: (index + 1) * 200,
    phonemes: [],
  };
}

function makeAssessment(words: WordScore[], overall = 80): AssessmentResult {
  return {
    provider: "fake",
    referenceText: words.map((w) => w.word).join(" "),
    locale: "en-US",
    overall,
    accuracy: overall,
    fluency: overall,
    completeness: overall,
    prosody: overall,
    words,
    latencyMs: 120,
    audioSeconds: 18,
  };
}

describe("autoBuildShadowPassages", () => {
  it("returns empty array for empty segments", () => {
    expect(autoBuildShadowPassages([])).toEqual([]);
  });

  it("keeps short lesson (< 15s) as a single passage", () => {
    const segments = [
      makeSegment("s1", 0, 5_000, "Good morning everyone."),
      makeSegment("s2", 5_000, 11_000, "Let's start the standup."),
    ];
    const passages = autoBuildShadowPassages(segments);
    expect(passages).toHaveLength(1);
    expect(passages[0].segmentIds).toEqual(["s1", "s2"]);
    expect(passages[0].durationMs).toBe(11_000);
    expect(passages[0].text).toBe("Good morning everyone. Let's start the standup.");
  });

  it("groups multi-sentence lesson into 15–30s passages", () => {
    const segments = [
      makeSegment("s1", 0, 7_000),
      makeSegment("s2", 7_000, 14_000),
      makeSegment("s3", 14_000, 21_000),
      makeSegment("s4", 21_000, 29_000),
      makeSegment("s5", 29_000, 37_000),
      makeSegment("s6", 37_000, 45_000),
    ];
    const passages = autoBuildShadowPassages(segments);
    expect(passages.length).toBe(2);
    for (const p of passages) {
      expect(p.durationMs).toBeGreaterThanOrEqual(15_000);
      expect(p.durationMs).toBeLessThanOrEqual(30_000);
    }
    expect(passages.flatMap((p) => p.segmentIds)).toEqual(["s1", "s2", "s3", "s4", "s5", "s6"]);
  });

  it("rebalances short trailing passage by merging into previous when <= 30s", () => {
    const segments = [
      makeSegment("s1", 0, 8_000),
      makeSegment("s2", 8_000, 16_000),
      makeSegment("s3", 16_000, 23_000),
      makeSegment("s4", 23_000, 28_000), // 5s trailing, total 28s <= 30s
    ];
    const passages = autoBuildShadowPassages(segments);
    expect(passages).toHaveLength(1);
    expect(passages[0].segmentIds).toEqual(["s1", "s2", "s3", "s4"]);
    expect(passages[0].durationMs).toBe(28_000);
  });

  it("rebalances short trailing passage by borrowing last sentence from previous when both land in 15–30s", () => {
    const segments = [
      makeSegment("s1", 0, 9_000),
      makeSegment("s2", 9_000, 18_000),
      makeSegment("s3", 18_000, 26_000), // group 1 = 26s
      makeSegment("s4", 26_000, 34_000), // group 2 = 8s (< 15s); borrow s3 -> group 1 = 18s, group 2 = 16s
    ];
    const passages = autoBuildShadowPassages(segments);
    expect(passages).toHaveLength(2);
    expect(passages[0].segmentIds).toEqual(["s1", "s2"]);
    expect(passages[0].durationMs).toBe(18_000);
    expect(passages[1].segmentIds).toEqual(["s3", "s4"]);
    expect(passages[1].durationMs).toBe(16_000);
  });

  it("keeps a single sentence > 30s intact as its own passage", () => {
    const segments = [
      makeSegment("s1", 0, 16_000),
      makeSegment("s2", 16_000, 52_000), // 36s single sentence
      makeSegment("s3", 52_000, 70_000),
    ];
    const passages = autoBuildShadowPassages(segments);
    expect(passages).toHaveLength(3);
    expect(passages[1].segmentIds).toEqual(["s2"]);
    expect(passages[1].durationMs).toBe(36_000);
  });
});

describe("validateShadowPassageIds & resolveShadowPassages", () => {
  const segments = [
    makeSegment("s1", 0, 8_000),
    makeSegment("s2", 8_000, 16_000),
    makeSegment("s3", 16_000, 24_000),
    makeSegment("s4", 24_000, 32_000),
  ];

  it("accepts exact ordered partition", () => {
    expect(validateShadowPassageIds(segments, [["s1", "s2"], ["s3", "s4"]])).toEqual([
      ["s1", "s2"],
      ["s3", "s4"],
    ]);
  });

  it("rejects missing, duplicate, out-of-order, or empty groups", () => {
    expect(validateShadowPassageIds(segments, [["s1", "s2"], ["s3"]])).toBeNull();
    expect(validateShadowPassageIds(segments, [["s1", "s2"], ["s2", "s3", "s4"]])).toBeNull();
    expect(validateShadowPassageIds(segments, [["s2", "s1"], ["s3", "s4"]])).toBeNull();
    expect(validateShadowPassageIds(segments, [["s1", "s2"], [], ["s3", "s4"]])).toBeNull();
    expect(validateShadowPassageIds(segments, "not-an-array")).toBeNull();
  });

  it("uses custom passages when valid and falls back to auto when invalid", () => {
    const custom = resolveShadowPassages(segments, [["s1"], ["s2", "s3", "s4"]]);
    expect(custom.map((p) => p.segmentIds)).toEqual([["s1"], ["s2", "s3", "s4"]]);

    const fallback = resolveShadowPassages(segments, [["s1", "s99"]]);
    expect(fallback.flatMap((p) => p.segmentIds)).toEqual(["s1", "s2", "s3", "s4"]);
  });
});

describe("movePassageBoundary", () => {
  const segments = [
    makeSegment("s1", 0, 8_000),
    makeSegment("s2", 8_000, 16_000),
    makeSegment("s3", 16_000, 24_000),
    makeSegment("s4", 24_000, 32_000),
  ];

  it("pushes last sentence down and pulls first sentence up", () => {
    const initial = resolveShadowPassages(segments, [["s1", "s2"], ["s3", "s4"]]);

    const pushed = movePassageBoundary(initial, 0, "push_down");
    expect(pushed.map((p) => p.segmentIds)).toEqual([["s1"], ["s2", "s3", "s4"]]);
    expect(pushed[0].durationMs).toBe(8_000);
    expect(pushed[1].durationMs).toBe(24_000);

    const pulled = movePassageBoundary(pushed, 0, "pull_up");
    expect(pulled.map((p) => p.segmentIds)).toEqual([["s1", "s2"], ["s3", "s4"]]);
  });

  it("never creates an empty passage", () => {
    const initial = resolveShadowPassages(segments, [["s1"], ["s2", "s3", "s4"]]);
    const pushed = movePassageBoundary(initial, 0, "push_down");
    expect(pushed.map((p) => p.segmentIds)).toEqual([["s1"], ["s2", "s3", "s4"]]);

    const singleLower = resolveShadowPassages(segments, [["s1", "s2", "s3"], ["s4"]]);
    const pulled = movePassageBoundary(singleLower, 0, "pull_up");
    expect(pulled.map((p) => p.segmentIds)).toEqual([["s1", "s2", "s3"], ["s4"]]);
  });
});

describe("passageDurationStatus & formatPassageTime", () => {
  it("classifies duration relative to 15–30s", () => {
    expect(passageDurationStatus(14_999)).toBe("short");
    expect(passageDurationStatus(15_000)).toBe("ok");
    expect(passageDurationStatus(22_500)).toBe("ok");
    expect(passageDurationStatus(30_000)).toBe("ok");
    expect(passageDurationStatus(30_001)).toBe("long");
  });

  it("formats mm:ss", () => {
    expect(formatPassageTime(0)).toBe("0:00");
    expect(formatPassageTime(15_000)).toBe("0:15");
    expect(formatPassageTime(75_400)).toBe("1:15");
  });
});

describe("splitPassageAssessmentBySentence", () => {
  const segments = [
    makeSegment("s1", 0, 5_000, "Good morning, everyone!"),
    makeSegment("s2", 5_000, 10_000, "Let's review the schedule."),
  ];

  it("maps matching words to each sentence and computes rounded averages", () => {
    const result = makeAssessment([
      makeWord(0, "Good", 90),
      makeWord(1, "morning", 80),
      makeWord(2, "everyone", 85),
      makeWord(3, "Let's", 70),
      makeWord(4, "review", 60, "mispronunciation"),
      makeWord(5, "the", 80),
      makeWord(6, "schedule", 90),
    ]);

    const rows = splitPassageAssessmentBySentence(segments, result);
    expect(rows).toHaveLength(2);
    expect(rows[0].segmentId).toBe("s1");
    expect(rows[0].score).toBe(85);
    expect(rows[0].words).toHaveLength(3);
    expect(rows[0].mispronunciationCount).toBe(0);

    expect(rows[1].segmentId).toBe("s2");
    expect(rows[1].score).toBe(75);
    expect(rows[1].words).toHaveLength(4);
    expect(rows[1].mispronunciationCount).toBe(1);
  });

  it("handles omissions (scored 0) and insertions (excluded from average)", () => {
    const result = makeAssessment([
      makeWord(0, "um", 40, "insertion"),
      makeWord(1, "Good", 100),
      makeWord(2, "morning", null, "omission"),
      makeWord(3, "everyone", 80),
      makeWord(4, "Let's", 90),
      makeWord(5, "uh", 50, "insertion"),
      makeWord(6, "review", 90),
      makeWord(7, "the", 90),
      makeWord(8, "schedule", 90),
    ]);

    const rows = splitPassageAssessmentBySentence(segments, result);
    expect(rows[0].insertionCount).toBe(1);
    expect(rows[0].omissionCount).toBe(1);
    expect(rows[0].score).toBe(60); // (100 + 0 + 80) / 3

    expect(rows[1].insertionCount).toBe(1);
    expect(rows[1].score).toBe(90);
  });

  it("never drops sentences when words array is empty or shorter than expected", () => {
    const emptyRows = splitPassageAssessmentBySentence(segments, makeAssessment([]));
    expect(emptyRows).toHaveLength(2);
    expect(emptyRows[0].score).toBe(0);
    expect(emptyRows[1].score).toBe(0);

    const shortRows = splitPassageAssessmentBySentence(
      segments,
      makeAssessment([makeWord(0, "Good", 88)]),
    );
    expect(shortRows).toHaveLength(2);
    expect(shortRows[0].score).toBe(88);
    expect(shortRows[1].score).toBe(0);
  });
});

describe("nextRecommendedSpeed", () => {
  it("steps 0.75 -> 0.9 -> 1 when score >= threshold", () => {
    expect(nextRecommendedSpeed(0.75, SHADOW_PASS_SCORE)).toBe(0.9);
    expect(nextRecommendedSpeed(0.9, 88)).toBe(1);
    expect(nextRecommendedSpeed(1, 95)).toBeNull();
  });

  it("returns null when score is below threshold", () => {
    expect(nextRecommendedSpeed(0.75, SHADOW_PASS_SCORE - 1)).toBeNull();
    expect(nextRecommendedSpeed(0.9, 60)).toBeNull();
  });
});

describe("PEEK_DURATION_MS", () => {
  it("is 3000ms", () => {
    expect(PEEK_DURATION_MS).toBe(3_000);
  });
});

describe("canAccessShadowBlind", () => {
  it("prioritizes speaker lock over everything", () => {
    expect(
      canAccessShadowBlind({
        speakerLocked: true,
        mode: "learner",
        requirePass: false,
        hasPassedShadowText: true,
      }),
    ).toEqual({ allowed: false, reason: "speaker" });
    expect(
      canAccessShadowBlind({
        speakerLocked: true,
        mode: "preview",
        requirePass: true,
        hasPassedShadowText: false,
      }),
    ).toEqual({ allowed: false, reason: "speaker" });
  });

  it("locks for learner when requirePass=true and hasPassedShadowText=false", () => {
    expect(
      canAccessShadowBlind({
        speakerLocked: false,
        mode: "learner",
        requirePass: true,
        hasPassedShadowText: false,
      }),
    ).toEqual({ allowed: false, reason: "need_shadow_text" });
  });

  it("allows when requirePass=false, or hasPassedShadowText=true, or preview mode", () => {
    expect(
      canAccessShadowBlind({
        speakerLocked: false,
        mode: "learner",
        requirePass: false,
        hasPassedShadowText: false,
      }),
    ).toEqual({ allowed: true, reason: null });
    expect(
      canAccessShadowBlind({
        speakerLocked: false,
        mode: "learner",
        requirePass: true,
        hasPassedShadowText: true,
      }),
    ).toEqual({ allowed: true, reason: null });
    expect(
      canAccessShadowBlind({
        speakerLocked: false,
        mode: "preview",
        requirePass: true,
        hasPassedShadowText: false,
      }),
    ).toEqual({ allowed: true, reason: null });
  });
});

describe("buildShadowFullHistory & summarizeShadowFullComparison", () => {
  it("returns null for empty or non-finite scores", () => {
    expect(buildShadowFullHistory([])).toBeNull();
    expect(buildShadowFullHistory([Number.NaN])).toBeNull();
  });

  it("builds history from oldest-first scores", () => {
    expect(buildShadowFullHistory([68.4, 82.6, 79.1])).toEqual({
      firstScore: 68.4,
      bestScore: 82.6,
      latestScore: 79.1,
      attemptCount: 3,
    });
  });

  it("summarizes first attempt without setting isNewBest", () => {
    expect(summarizeShadowFullComparison(null, 74.2)).toEqual({
      firstScore: 74.2,
      bestScore: 74.2,
      previousBestScore: null,
      attemptCount: 1,
      deltaFromFirst: 0,
      deltaFromBest: 0,
      isNewBest: false,
    });
  });

  it("marks isNewBest=true when current exceeds previous best", () => {
    const history = buildShadowFullHistory([70, 81.5]);
    expect(summarizeShadowFullComparison(history, 86.2)).toEqual({
      firstScore: 70,
      bestScore: 86.2,
      previousBestScore: 81.5,
      attemptCount: 3,
      deltaFromFirst: 16.2,
      deltaFromBest: 4.7,
      isNewBest: true,
    });
  });

  it("keeps previous best and computes negative delta when current is lower or equal", () => {
    const history = buildShadowFullHistory([70, 85]);
    expect(summarizeShadowFullComparison(history, 80)).toEqual({
      firstScore: 70,
      bestScore: 85,
      previousBestScore: 85,
      attemptCount: 3,
      deltaFromFirst: 10,
      deltaFromBest: -5,
      isNewBest: false,
    });

    expect(summarizeShadowFullComparison(history, 85)).toEqual({
      firstScore: 70,
      bestScore: 85,
      previousBestScore: 85,
      attemptCount: 3,
      deltaFromFirst: 15,
      deltaFromBest: 0,
      isNewBest: false,
    });
  });
});
