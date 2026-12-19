import { describe, expect, it } from "vitest";
import type { PlayerSegment } from "@/features/player/controls";
import { buildRepeatQueue, extractShadowSegmentIds } from "./queue";

function makeSegment(id: string, index: number): PlayerSegment {
  return {
    id,
    speaker: "A",
    speakerLabel: "An",
    startMs: index * 2000,
    endMs: (index + 1) * 2000,
    text: `Sentence ${id}`,
    vi: `Câu ${id}`,
    words: [{ t: "Sentence", s: index * 2000, e: index * 2000 + 500, stress: false, weak: false, linkNext: false }],
  };
}

describe("extractShadowSegmentIds", () => {
  it("ưu tiên payload.tests.shadow và giữ nguyên thứ tự", () => {
    const payload = {
      tests: { shadow: ["s4", "s2", "s1", "s2"] },
      segments: [
        { id: "s1", shadow: true },
        { id: "s2", shadow: true },
        { id: "s3", shadow: false },
        { id: "s4", shadow: true },
      ],
    };
    expect(extractShadowSegmentIds(payload)).toEqual(["s4", "s2", "s1"]);
  });

  it("fallback về segment.shadow === true cho bài cũ không có tests.shadow", () => {
    const payload = {
      tests: { mcq: [] },
      segments: [
        { id: "s1", shadow: false },
        { id: "s2", shadow: true },
        { id: "s3", shadow: true },
      ],
    };
    expect(extractShadowSegmentIds(payload)).toEqual(["s2", "s3"]);
  });

  it("trả mảng rỗng với payload không hợp lệ", () => {
    expect(extractShadowSegmentIds(null)).toEqual([]);
    expect(extractShadowSegmentIds({})).toEqual([]);
  });
});

describe("buildRepeatQueue", () => {
  const segments = [
    makeSegment("s1", 0),
    makeSegment("s2", 1),
    makeSegment("s3", 2),
    makeSegment("s4", 3),
    makeSegment("s5", 4),
  ];

  it("xếp nghe sót → trọng tâm đúng thứ tự → câu còn lại, khử trùng và bỏ ID lạ", () => {
    const queue = buildRepeatQueue(
      segments,
      ["s4", "s99", "s2", "s4"],
      ["s5", "s2", "s1", "s88"],
    );

    expect(queue.map((q) => [q.segment.id, q.source])).toEqual([
      ["s4", "missed"],
      ["s2", "missed"],
      ["s5", "focus"],
      ["s1", "focus"],
      ["s3", "lesson"],
    ]);
  });

  it("trả toàn bộ bài theo thứ tự gốc khi không có nghe sót và trọng tâm", () => {
    const queue = buildRepeatQueue(segments, [], []);
    expect(queue.map((q) => [q.segment.id, q.source])).toEqual([
      ["s1", "lesson"],
      ["s2", "lesson"],
      ["s3", "lesson"],
      ["s4", "lesson"],
      ["s5", "lesson"],
    ]);
  });
});
