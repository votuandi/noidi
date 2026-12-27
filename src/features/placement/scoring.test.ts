import { describe, expect, it } from "vitest";
import type { DictationSegment } from "../tests/dictation";
import {
  computeListenLevel,
  computeSpeakLevel,
  gradePlacementClip,
  pickRecommendedLesson,
  shouldStopEarly,
  type RecommendedLessonCandidate,
} from "./scoring";

const sampleSegment: DictationSegment = {
  id: "s1",
  text: "We need to send the report before Friday.",
  startMs: 1000,
  endMs: 4200,
  words: [
    { t: "We", s: 1000, e: 1200 },
    { t: "need", s: 1200, e: 1500 },
    { t: "to", s: 1500, e: 1700, weak: true },
    { t: "send", s: 1700, e: 2100 },
    { t: "the", s: 2100, e: 2300, weak: true },
    { t: "report", s: 2300, e: 2900 },
    { t: "before", s: 2900, e: 3500 },
    { t: "Friday", s: 3500, e: 4200 },
  ],
};

describe("gradePlacementClip", () => {
  it("chấm 100 điểm và đạt khi chép đúng và chọn đúng đáp án", () => {
    const res = gradePlacementClip(
      sampleSegment,
      1,
      "We need to send the report before Friday.",
      1,
    );
    expect(res.dictationScore).toBe(100);
    expect(res.questionCorrect).toBe(true);
    expect(res.score).toBe(100);
    expect(res.passed).toBe(true);
  });

  it("áp dụng trọng số 60% chép + 40% câu hỏi và ngưỡng đạt >= 65 & dictation >= 50", () => {
    // Chép đúng hoàn toàn (100) nhưng sai câu hỏi (0) => 60 điểm => không đạt
    const wrongQuestion = gradePlacementClip(
      sampleSegment,
      1,
      "We need to send the report before Friday.",
      0,
    );
    expect(wrongQuestion.dictationScore).toBe(100);
    expect(wrongQuestion.questionCorrect).toBe(false);
    expect(wrongQuestion.score).toBe(60);
    expect(wrongQuestion.passed).toBe(false);

    // Chép đúng 4/8 từ (50%) + đúng câu hỏi (100) => 50*0.6 + 40 = 70 => đạt
    const halfDictation = gradePlacementClip(
      sampleSegment,
      2,
      "We need send report",
      2,
    );
    expect(halfDictation.dictationScore).toBe(50);
    expect(halfDictation.questionCorrect).toBe(true);
    expect(halfDictation.score).toBe(70);
    expect(halfDictation.passed).toBe(true);

    // Chép quá ít (< 50%) dù đúng câu hỏi vẫn không đạt
    const lowDictation = gradePlacementClip(sampleSegment, 0, "Friday", 0);
    expect(lowDictation.dictationScore).toBeLessThan(50);
    expect(lowDictation.passed).toBe(false);
  });
});

describe("shouldStopEarly", () => {
  it("trả true khi sai 2 đoạn liên tiếp ở cuối", () => {
    expect(shouldStopEarly([{ passed: false }, { passed: false }])).toBe(true);
    expect(
      shouldStopEarly([{ passed: true }, { passed: false }, { passed: false }]),
    ).toBe(true);
  });

  it("trả false khi mới sai 1 đoạn hoặc sai xen kẽ", () => {
    expect(shouldStopEarly([])).toBe(false);
    expect(shouldStopEarly([{ passed: false }])).toBe(false);
    expect(
      shouldStopEarly([{ passed: false }, { passed: true }, { passed: false }]),
    ).toBe(false);
  });
});

describe("computeListenLevel", () => {
  it("quy đổi đúng từ band cao nhất đạt được sang CEFR A2/B1/B2", () => {
    expect(computeListenLevel([])).toEqual({ highestBand: null, listenLevel: "A2" });
    expect(computeListenLevel([{ band: "A2", passed: false }])).toEqual({
      highestBand: null,
      listenLevel: "A2",
    });
    expect(
      computeListenLevel([
        { band: "A2", passed: true },
        { band: "A2+", passed: true },
        { band: "B1", passed: false },
      ]),
    ).toEqual({ highestBand: "A2+", listenLevel: "A2" });
    expect(
      computeListenLevel([
        { band: "A2", passed: true },
        { band: "B1", passed: true },
        { band: "B1+", passed: true },
        { band: "B2", passed: false },
      ]),
    ).toEqual({ highestBand: "B1+", listenLevel: "B1" });
    expect(
      computeListenLevel([
        { band: "B1", passed: true },
        { band: "B2", passed: true },
      ]),
    ).toEqual({ highestBand: "B2", listenLevel: "B2" });
    expect(
      computeListenLevel([{ band: "B2+", passed: true }]),
    ).toEqual({ highestBand: "B2+", listenLevel: "B2" });
  });
});

describe("computeSpeakLevel", () => {
  it("quy đổi điểm trung bình nói và dùng fallback khi bỏ qua", () => {
    expect(computeSpeakLevel([], "B1")).toBe("B1");
    expect(computeSpeakLevel([55, 58, 59], "B2")).toBe("A2");
    expect(computeSpeakLevel([60, 70, 79], "A2")).toBe("B1");
    expect(computeSpeakLevel([80, 85, 90], "A2")).toBe("B2");
  });
});

describe("pickRecommendedLesson", () => {
  const lessons: RecommendedLessonCandidate[] = [
    { slug: "a2-small-talk", title: "Small talk", topic: "small-talk", cefr: "A2", durationMs: 60000, status: "published" },
    { slug: "b1-news", title: "Tech News", topic: "news", cefr: "B1", durationMs: 90000, status: "published" },
    { slug: "b1-meetings", title: "Weekly Sync", topic: "meetings", cefr: "B1", durationMs: 80000, status: "published" },
    { slug: "b2-presentations", title: "Pitch", topic: "presentations", cefr: "B2", durationMs: 120000, status: "draft" },
  ];

  it("ưu tiên bài published khớp cả trình độ và mục tiêu", () => {
    const picked = pickRecommendedLesson(lessons, "B1", "meetings_work");
    expect(picked?.slug).toBe("b1-meetings");
  });

  it("rơi về bài khớp trình độ khi không có bài khớp mục tiêu", () => {
    const picked = pickRecommendedLesson(lessons, "B1", "presentations");
    expect(picked?.slug).toBe("b1-meetings");
  });

  it("bỏ qua bài chưa xuất bản và chọn bài có trình độ gần nhất", () => {
    const picked = pickRecommendedLesson(lessons, "B2", "presentations");
    expect(picked?.slug).toBe("b1-meetings");
  });

  it("trả null khi không có bài published nào", () => {
    const picked = pickRecommendedLesson([lessons[3]], "B2", "presentations");
    expect(picked).toBeNull();
  });
});
