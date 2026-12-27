import { describe, expect, it } from "vitest";
import {
  pickLowestSentencesThisWeek,
  type SpeechAttemptRow,
} from "./lowest-sentences";

function makeRow(
  overrides: Partial<SpeechAttemptRow> & { segmentId: string; overall: number },
): SpeechAttemptRow {
  return {
    lessonId: "lesson-1",
    lessonSlug: "daily-standup",
    lessonTitle: "Daily Standup",
    text: `Sentence ${overrides.segmentId}`,
    vi: `Câu ${overrides.segmentId}`,
    createdAt: "2026-12-26T09:00:00.000Z",
    ...overrides,
  };
}

describe("pickLowestSentencesThisWeek", () => {
  it("trả mảng rỗng khi không có dữ liệu", () => {
    expect(pickLowestSentencesThisWeek([])).toEqual([]);
  });

  it("chỉ giữ điểm mới nhất cho mỗi (lessonId, segmentId) và sắp xếp điểm thấp nhất trước", () => {
    const rows: SpeechAttemptRow[] = [
      makeRow({
        segmentId: "s1",
        overall: 42.4,
        createdAt: "2026-12-24T08:00:00.000Z",
      }),
      makeRow({
        segmentId: "s1",
        overall: 85.6,
        createdAt: "2026-12-26T08:00:00.000Z",
      }),
      makeRow({
        segmentId: "s2",
        overall: 55.2,
        createdAt: "2026-12-25T08:00:00.000Z",
      }),
      makeRow({
        lessonId: "lesson-2",
        lessonSlug: "client-call",
        lessonTitle: "Client Call",
        segmentId: "s1",
        overall: 48.8,
        createdAt: "2026-12-25T10:00:00.000Z",
      }),
    ];

    const result = pickLowestSentencesThisWeek(rows);
    expect(result.map((item) => [item.lessonSlug, item.segmentId, item.score])).toEqual([
      ["client-call", "s1", 49],
      ["daily-standup", "s2", 55],
      ["daily-standup", "s1", 86],
    ]);
  });

  it("cắt tối đa 5 câu và tie-break theo createdAt mới hơn rồi segmentId tăng dần", () => {
    const rows: SpeechAttemptRow[] = [
      makeRow({ segmentId: "s1", overall: 60, createdAt: "2026-12-26T07:00:00.000Z" }),
      makeRow({ segmentId: "s2", overall: 60, createdAt: "2026-12-26T09:00:00.000Z" }),
      makeRow({ segmentId: "s3", overall: 50, createdAt: "2026-12-26T08:00:00.000Z" }),
      makeRow({ segmentId: "s4", overall: 70, createdAt: "2026-12-26T08:00:00.000Z" }),
      makeRow({ segmentId: "s5", overall: 40, createdAt: "2026-12-26T08:00:00.000Z" }),
      makeRow({ segmentId: "s6", overall: 80, createdAt: "2026-12-26T08:00:00.000Z" }),
      makeRow({ segmentId: "s7", overall: 60, createdAt: "2026-12-26T09:00:00.000Z" }),
    ];

    const result = pickLowestSentencesThisWeek(rows);
    expect(result).toHaveLength(5);
    expect(result.map((r) => r.segmentId)).toEqual(["s5", "s3", "s2", "s7", "s1"]);
  });
});
