import { describe, expect, it } from "vitest";
import {
  createShuffleMap,
  fullMcqFrom,
  gradeMcq,
  parseMcqAttemptBody,
  publicMcqFrom,
  shuffleIndices,
  type McqFullQuestion,
  type McqSegmentRef,
} from "./mcq";

const SAMPLE_PAYLOAD = {
  tests: {
    mcq: [
      {
        id: "q1",
        kind: "main-idea",
        question: "Cuộc trao đổi chủ yếu nói về điều gì?",
        options: ["A", "B", "C", "D"],
        answer: 0,
        segmentId: "s1",
        startMs: 0,
        endMs: 2000,
        explanation: "Câu đầu nêu rõ mục đích cuộc họp.",
      },
      {
        id: "q2",
        kind: "detail",
        question: "Kiểm thử cần thêm mấy ngày?",
        options: ["1", "2", "3", "4"],
        answer: 1,
        segmentId: "s2",
        startMs: 2500,
        endMs: 5000,
      },
      {
        id: "q3",
        kind: "inference",
        question: "Có thể suy ra điều gì?",
        options: ["X", "Y", "Z", "W"],
        answer: 2,
        segmentId: "s3",
        startMs: 5500,
        endMs: 8000,
      },
    ],
  },
};

const SAMPLE_SEGMENTS: McqSegmentRef[] = [
  { id: "s1", text: "Yesterday I finished the login flow.", vi: "Hôm qua tôi xong luồng đăng nhập.", startMs: 0, endMs: 2000 },
  { id: "s2", text: "The tests are taking two extra days.", vi: "Phần kiểm thử tốn thêm hai ngày.", startMs: 2500, endMs: 5000 },
  { id: "s3", text: "We can still deliver by Friday.", vi: "Chúng ta vẫn giao kịp thứ Sáu.", startMs: 5500, endMs: 8000 },
];

describe("publicMcqFrom & fullMcqFrom", () => {
  it("strips answer, segmentId, startMs, endMs, explanation from public questions", () => {
    const pub = publicMcqFrom(SAMPLE_PAYLOAD);
    expect(pub).toHaveLength(3);
    for (const q of pub) {
      expect(Object.keys(q).sort()).toEqual(["id", "kind", "options", "question"]);
      expect("answer" in q).toBe(false);
      expect("segmentId" in q).toBe(false);
      expect("startMs" in q).toBe(false);
      expect("endMs" in q).toBe(false);
      expect("explanation" in q).toBe(false);
    }
  });

  it("extracts full MCQ including optional trimmed explanation", () => {
    const full = fullMcqFrom(SAMPLE_PAYLOAD);
    expect(full).toHaveLength(3);
    expect(full[0]?.explanation).toBe("Câu đầu nêu rõ mục đích cuộc họp.");
    expect(full[1]?.explanation).toBeUndefined();
  });

  it("returns empty array for invalid payloads", () => {
    expect(publicMcqFrom(null)).toEqual([]);
    expect(publicMcqFrom({})).toEqual([]);
    expect(fullMcqFrom({ tests: { mcq: [{ id: "bad" }] } })).toEqual([]);
  });
});

describe("shuffleIndices & createShuffleMap", () => {
  it("preserves all 4 indices and produces different orders for different RNGs", () => {
    const a = shuffleIndices(() => 0);
    const b = shuffleIndices(() => 0.99);
    expect([...a].sort()).toEqual([0, 1, 2, 3]);
    expect([...b].sort()).toEqual([0, 1, 2, 3]);
    expect(a).not.toEqual(b);
  });

  it("maps every question id to a valid permutation", () => {
    const map = createShuffleMap([{ id: "q1" }, { id: "q2" }], () => 0.3);
    expect(Object.keys(map)).toEqual(["q1", "q2"]);
    expect([...map.q1].sort()).toEqual([0, 1, 2, 3]);
    expect([...map.q2].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe("gradeMcq", () => {
  it("computes rounded percentage score and falls back to segment.vi when explanation is missing", () => {
    const questions = fullMcqFrom(SAMPLE_PAYLOAD);
    const graded = gradeMcq(questions, { q1: 0, q2: 1, q3: 0 }, SAMPLE_SEGMENTS);
    expect(graded.correctCount).toBe(2);
    expect(graded.totalCount).toBe(3);
    expect(graded.score).toBe(66.67);
    expect(graded.results[0]).toMatchObject({
      id: "q1",
      selected: 0,
      answer: 0,
      correct: true,
      explanation: "Câu đầu nêu rõ mục đích cuộc họp.",
      evidenceText: "Yesterday I finished the login flow.",
      evidenceVi: "Hôm qua tôi xong luồng đăng nhập.",
    });
    expect(graded.results[1]).toMatchObject({
      id: "q2",
      correct: true,
      explanation: "Phần kiểm thử tốn thêm hai ngày.",
    });
    expect(graded.results[2]).toMatchObject({
      id: "q3",
      selected: 0,
      answer: 2,
      correct: false,
      explanation: "Chúng ta vẫn giao kịp thứ Sáu.",
    });
  });

  it("falls back to segment timing when question startMs/endMs are invalid", () => {
    const questions: McqFullQuestion[] = [
      {
        id: "q1",
        kind: "detail",
        question: "Test?",
        options: ["A", "B", "C", "D"],
        answer: 0,
        segmentId: "s2",
        startMs: 0,
        endMs: 0,
      },
    ];
    const graded = gradeMcq(questions, { q1: 0 }, SAMPLE_SEGMENTS);
    expect(graded.results[0]?.startMs).toBe(2500);
    expect(graded.results[0]?.endMs).toBe(5000);
  });
});

describe("parseMcqAttemptBody", () => {
  const valid = {
    type: "mcq",
    slug: "standup-delay-b1",
    version: 1,
    practiceMode: false,
    answers: { q1: 0, q2: 3 },
  };

  it("accepts a valid request body", () => {
    expect(parseMcqAttemptBody(JSON.stringify(valid))).toEqual(valid);
  });

  it("rejects extra fields such as score", () => {
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, score: 100 }))).toBeNull();
  });

  it("rejects out-of-range or non-integer answer indices", () => {
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, answers: { q1: -1 } }))).toBeNull();
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, answers: { q1: 4 } }))).toBeNull();
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, answers: { q1: 1.5 } }))).toBeNull();
  });

  it("rejects bad slug, empty answers, or invalid JSON", () => {
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, slug: "../bad" }))).toBeNull();
    expect(parseMcqAttemptBody(JSON.stringify({ ...valid, answers: {} }))).toBeNull();
    expect(parseMcqAttemptBody("{")).toBeNull();
    expect(parseMcqAttemptBody("[]")).toBeNull();
  });
});
