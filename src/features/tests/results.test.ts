import { describe, expect, it } from "vitest";
import {
  aggregateListeningErrors,
  compareWithRecentLessons,
  computeWeightedListeningScore,
  emptyErrorStats,
  extractMissedSentences,
  hydrateMissedSentences,
  parseListeningResultBody,
  summarizeAttemptHistory,
  type ListeningErrorStats,
  type ListeningResultSnapshot,
} from "./results";
import type { StoredMcqAnswers } from "./mcq";
import type { StoredGapAnswers } from "./gaps";
import type { StoredDictationAnswers } from "./dictation";

describe("parseListeningResultBody", () => {
  it("chấp nhận payload hợp lệ có đúng 2 khóa slug và version", () => {
    expect(parseListeningResultBody(JSON.stringify({ slug: "standup-delay-b1", version: 2 }))).toEqual({
      slug: "standup-delay-b1",
      version: 2,
    });
  });

  it("từ chối payload có khóa thừa như score giả", () => {
    expect(
      parseListeningResultBody(JSON.stringify({ slug: "standup-delay-b1", version: 1, score: 100 })),
    ).toBeNull();
  });

  it("từ chối slug sai định dạng, version <= 0, không phải JSON hoặc thiếu khóa", () => {
    expect(parseListeningResultBody(JSON.stringify({ slug: "BAD SLUG", version: 1 }))).toBeNull();
    expect(parseListeningResultBody(JSON.stringify({ slug: "standup-delay-b1", version: 0 }))).toBeNull();
    expect(parseListeningResultBody(JSON.stringify({ slug: "standup-delay-b1", version: 1.5 }))).toBeNull();
    expect(parseListeningResultBody(JSON.stringify({ slug: "standup-delay-b1" }))).toBeNull();
    expect(parseListeningResultBody("not-json")).toBeNull();
  });
});

describe("computeWeightedListeningScore", () => {
  it("tính đúng trọng số 25/25/30/20 khi đủ cả 4 phần", () => {
    expect(
      computeWeightedListeningScore({
        mcq: 80,
        gap: 60,
        dictation: 100,
        summary: 50,
      }),
    ).toBe(75);
  });

  it("bỏ qua phần chưa làm và chuẩn hóa lại tổng trọng số", () => {
    // Chỉ MCQ (0.25) và Dictation (0.30): (80*0.25 + 100*0.30) / 0.55 = 50 / 0.55 = 90.909... -> 90.91
    expect(
      computeWeightedListeningScore({
        mcq: 80,
        gap: null,
        dictation: 100,
        summary: null,
      }),
    ).toBe(90.91);

    // Chỉ làm 1 phần
    expect(
      computeWeightedListeningScore({
        mcq: null,
        gap: null,
        dictation: null,
        summary: 72.5,
      }),
    ).toBe(72.5);

    // Bỏ 1 phần (summary = null): (100*0.25 + 80*0.25 + 70*0.30) / 0.80 = 66 / 0.80 = 82.5
    expect(
      computeWeightedListeningScore({
        mcq: 100,
        gap: 80,
        dictation: 70,
        summary: null,
      }),
    ).toBe(82.5);
  });

  it("trả null nếu cả 4 phần đều chưa làm", () => {
    expect(
      computeWeightedListeningScore({
        mcq: null,
        gap: null,
        dictation: null,
        summary: null,
      }),
    ).toBeNull();
  });
});

describe("aggregateListeningErrors", () => {
  it("gom đúng 5 nhóm lỗi từ gap (chỉ wrong) và dictation", () => {
    const gap: StoredGapAnswers = {
      version: 1,
      byGroup: {},
      items: [
        { id: "g1", segmentId: "s1", kind: "final-s", group: "final-sound", input: "task", status: "wrong" },
        { id: "g2", segmentId: "s1", kind: "weak-form", group: "weak-form", input: "ta", status: "near" },
        { id: "g3", segmentId: "s2", kind: "linking", group: "linking", input: "x", status: "wrong" },
        { id: "g4", segmentId: "s2", kind: "number", group: "number-name", input: "15", status: "wrong" },
        { id: "g5", segmentId: "s3", kind: "proper-noun", group: "number-name", input: "Alex", status: "correct" },
      ],
    };

    const dictation: StoredDictationAnswers = {
      version: 1,
      byKind: {},
      items: [
        {
          id: "d1",
          segmentId: "s1",
          input: "we finish report",
          score: 60,
          correctCount: 2,
          totalRefWords: 4,
          totalInputWords: 3,
          errors: [
            { kind: "missing-final-sound", expected: "finished", actual: "finish", refIndex: 1, startMs: 100, endMs: 200 },
            { kind: "missing-function-word", expected: "the", actual: null, refIndex: 2, startMs: 200, endMs: 250 },
            { kind: "missing-word", expected: "weekly", actual: null, refIndex: 3, startMs: 250, endMs: 400 },
            { kind: "wrong-word", expected: "deck", actual: "desk", refIndex: 4, startMs: 400, endMs: 500 },
            { kind: "extra-word", expected: null, actual: "now", refIndex: null, startMs: 500, endMs: 600 },
          ],
        },
      ],
    };

    expect(aggregateListeningErrors({ gap, dictation })).toEqual({
      "final-sound": 2,
      "weak-form": 1,
      linking: 1,
      "number-name": 1,
      "word-miss": 3,
    });
  });

  it("trả toàn số 0 khi không có gap hoặc dictation", () => {
    expect(aggregateListeningErrors({})).toEqual(emptyErrorStats());
  });
});

describe("compareWithRecentLessons", () => {
  const makeStats = (overrides: Partial<ListeningErrorStats>): ListeningErrorStats => ({
    ...emptyErrorStats(),
    ...overrides,
  });

  it("trả trend = 'none' khi chưa có bài trước đó (0 bài)", () => {
    const res = compareWithRecentLessons(makeStats({ "final-sound": 2 }), []);
    expect(res.recentLessonCount).toBe(0);
    expect(res.items.every((item) => item.trend === "none" && item.recentAvg === null && item.delta === null)).toBe(true);
  });

  it("so sánh với 2 bài gần nhất và gán đúng trend better / worse / same", () => {
    const current = makeStats({
      "final-sound": 1, // avg 3.0 -> delta -2.0 -> better
      "weak-form": 2, // avg 2.0 -> delta 0 -> same
      linking: 3, // avg 1.5 -> delta +1.5 -> worse
      "number-name": 1, // avg 1.0 -> delta 0 -> same
      "word-miss": 0, // avg 0 -> delta 0 -> same
    });
    const recent = [
      makeStats({ "final-sound": 4, "weak-form": 2, linking: 1, "number-name": 1 }),
      makeStats({ "final-sound": 2, "weak-form": 2, linking: 2, "number-name": 1 }),
    ];

    const res = compareWithRecentLessons(current, recent);
    expect(res.recentLessonCount).toBe(2);
    const byGroup = Object.fromEntries(res.items.map((i) => [i.group, i]));
    expect(byGroup["final-sound"]).toMatchObject({ current: 1, recentAvg: 3, delta: -2, trend: "better" });
    expect(byGroup["weak-form"]).toMatchObject({ current: 2, recentAvg: 2, delta: 0, trend: "same" });
    expect(byGroup.linking).toMatchObject({ current: 3, recentAvg: 1.5, delta: 1.5, trend: "worse" });
  });

  it("chỉ lấy tối đa 5 bài gần nhất khi truyền 6 bài", () => {
    const recent = [
      makeStats({ "final-sound": 1 }),
      makeStats({ "final-sound": 1 }),
      makeStats({ "final-sound": 1 }),
      makeStats({ "final-sound": 1 }),
      makeStats({ "final-sound": 1 }),
      makeStats({ "final-sound": 100 }), // bài thứ 6 phải bị bỏ qua
    ];
    const res = compareWithRecentLessons(makeStats({ "final-sound": 1 }), recent);
    expect(res.recentLessonCount).toBe(5);
    const fs = res.items.find((i) => i.group === "final-sound");
    expect(fs?.recentAvg).toBe(1);
    expect(fs?.trend).toBe("same");
  });
});

describe("extractMissedSentences & hydrateMissedSentences", () => {
  it("xếp hạng theo trọng số, bỏ segment không hợp lệ, tie-break theo thứ tự transcript và cắt tối đa 5 câu", () => {
    const mcq: StoredMcqAnswers = {
      version: 1,
      practiceMode: false,
      items: [
        { id: "q1", selected: 1, correct: false, segmentId: "s1" }, // +1.5
        { id: "q2", selected: 0, correct: true, segmentId: "s2" }, // 0
        { id: "q3", selected: 2, correct: false, segmentId: "s6" }, // +1.5
        { id: "q4", selected: 2, correct: false, segmentId: "s7" }, // +1.5
        { id: "q5", selected: 2, correct: false, segmentId: "invalid-seg" }, // bị bỏ qua
      ],
    };

    const gap: StoredGapAnswers = {
      version: 1,
      byGroup: {},
      items: [
        { id: "g1", segmentId: "s3", kind: "final-s", group: "final-sound", input: "", status: "wrong" }, // +2
        { id: "g2", segmentId: "s4", kind: "linking", group: "linking", input: "", status: "wrong" }, // +2
        { id: "g3", segmentId: "s5", kind: "weak-form", group: "weak-form", input: "", status: "wrong" }, // +2
        { id: "g4", segmentId: "s2", kind: "number", group: "number-name", input: "", status: "near" }, // 0
      ],
    };

    const dictation: StoredDictationAnswers = {
      version: 1,
      byKind: {},
      items: [
        {
          id: "d1",
          segmentId: "s4",
          input: "",
          score: 0,
          correctCount: 0,
          totalRefWords: 2,
          totalInputWords: 0,
          errors: [
            { kind: "missing-word", expected: "we", actual: null, refIndex: 0, startMs: 0, endMs: 100 },
            { kind: "missing-final-sound", expected: "builds", actual: "build", refIndex: 1, startMs: 100, endMs: 200 },
          ],
        }, // s4 thêm +4 -> tổng 6
      ],
    };

    const validIds = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"];
    const missed = extractMissedSentences({ mcq, gap, dictation, validSegmentIds: validIds });

    expect(missed).toHaveLength(5);
    // Thứ tự mong đợi: s4 (6), s3 (2), s5 (2), s1 (1.5), s6 (1.5) — s7 bị cắt vì quá 5 câu
    expect(missed.map((m) => m.segmentId)).toEqual(["s4", "s3", "s5", "s1", "s6"]);
    expect(missed[0]).toEqual({
      segmentId: "s4",
      sources: ["gap", "dictation"],
      errorCount: 3,
      groups: ["final-sound", "linking", "word-miss"],
    });

    const hydrated = hydrateMissedSentences(missed, [
      { id: "s4", speakerLabel: "Alex", text: "We finalized the build.", vi: "Chúng tôi chốt bản dựng.", startMs: 4000, endMs: 6500 },
      { id: "s3", speakerLabel: "Mai", text: "Three tasks remain.", vi: null, startMs: 2000, endMs: 3500 },
    ]);
    expect(hydrated).toHaveLength(2);
    expect(hydrated[0]).toMatchObject({
      segmentId: "s4",
      speaker: "Alex",
      text: "We finalized the build.",
      vi: "Chúng tôi chốt bản dựng.",
      startMs: 4000,
      endMs: 6500,
    });
  });
});

describe("summarizeAttemptHistory", () => {
  const snap = (attemptNo: number, overallScore: number): ListeningResultSnapshot => ({
    id: `r-${attemptNo}`,
    attemptNo,
    createdAt: `2026-12-19T0${attemptNo}:00:00.000Z`,
    scores: { mcq: overallScore, gap: null, dictation: null, summary: null },
    overallScore,
    errorStats: emptyErrorStats(),
    missedSegmentIds: [],
    missedDetails: [],
  });

  it("giữ đúng first (attemptNo nhỏ nhất), latest (attemptNo lớn nhất), best (overallScore cao nhất, tie-break mới nhất)", () => {
    const summary = summarizeAttemptHistory([snap(2, 90), snap(1, 65), snap(3, 90), snap(4, 82)]);
    expect(summary.totalAttempts).toBe(4);
    expect(summary.first?.attemptNo).toBe(1);
    expect(summary.latest?.attemptNo).toBe(4);
    expect(summary.best?.attemptNo).toBe(3);
    expect(summary.best?.overallScore).toBe(90);
  });

  it("trả null cho danh sách rỗng", () => {
    expect(summarizeAttemptHistory([])).toEqual({
      latest: null,
      first: null,
      best: null,
      totalAttempts: 0,
    });
  });
});
