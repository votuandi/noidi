import { describe, expect, it } from "vitest";
import type { PlayerSegment } from "@/features/player/controls";
import { buildPracticePlan, CHUNK_WORD_THRESHOLD, splitIntoChunks } from "./chunks";

function makeSegment(tokens: string[], gapsMs?: Record<number, number>): PlayerSegment {
  let t = 1000;
  const words = tokens.map((token, i) => {
    const s = t;
    const e = s + 250;
    t = e + (gapsMs?.[i] ?? 30);
    return { t: token, s, e, stress: false, weak: false, linkNext: false };
  });
  return {
    id: "s1",
    speaker: "A",
    speakerLabel: "Minh",
    startMs: words[0]?.s ?? 1000,
    endMs: words[words.length - 1]?.e ?? 2000,
    text: tokens.join(" "),
    vi: "Bản dịch câu",
    words,
  };
}

describe("splitIntoChunks", () => {
  it("giữ nguyên 1 mục full cho câu <= 12 từ", () => {
    const tokens = Array.from({ length: CHUNK_WORD_THRESHOLD }, (_, i) => `word${i + 1}`);
    const seg = makeSegment(tokens);
    const items = splitIntoChunks({ segment: seg, source: "focus" });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      segmentId: "s1",
      kind: "full",
      chunkIndex: 0,
      chunkTotal: 1,
      text: seg.text,
      startMs: seg.startMs,
      endMs: seg.endMs,
      wordCount: CHUNK_WORD_THRESHOLD,
    });
  });

  it("tách câu > 12 từ tại dấu câu và thêm bước ghép cả câu ở cuối", () => {
    const tokens = [
      "Could", "you", "send", "me", "the", "latest", "report,",
      "and", "also", "update", "the", "client", "before", "Friday?",
    ];
    const seg = makeSegment(tokens);
    const items = splitIntoChunks({ segment: seg, source: "missed" });

    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      kind: "chunk",
      chunkIndex: 0,
      chunkTotal: 2,
      text: "Could you send me the latest report,",
      startMs: seg.words[0].s,
      endMs: seg.words[6].e,
    });
    expect(items[1]).toMatchObject({
      kind: "chunk",
      chunkIndex: 1,
      chunkTotal: 2,
      text: "and also update the client before Friday?",
      startMs: seg.words[7].s,
      endMs: seg.words[13].e,
    });
    expect(items[2]).toMatchObject({
      kind: "full",
      chunkIndex: 2,
      chunkTotal: 2,
      text: seg.text,
      startMs: seg.startMs,
      endMs: seg.endMs,
    });
  });

  it("ưu tiên tách trước liên từ khi không có dấu câu", () => {
    const tokens = [
      "We", "need", "to", "review", "the", "budget",
      "because", "the", "vendor", "changed", "the", "price", "yesterday",
    ];
    const seg = makeSegment(tokens);
    const items = splitIntoChunks({ segment: seg, source: "lesson" });

    expect(items).toHaveLength(3);
    expect(items[0].text).toBe("We need to review the budget");
    expect(items[1].text).toBe("because the vendor changed the price yesterday");
    expect(items[2].kind).toBe("full");
  });

  it("tách tại khoảng nghỉ lớn nhất khi không có dấu câu và liên từ", () => {
    const tokens = [
      "Please", "confirm", "our", "meeting", "room", "booking",
      "early", "tomorrow", "morning", "with", "the", "front", "desk",
    ];
    // Khoảng nghỉ 400ms sau từ index 5 ("booking")
    const seg = makeSegment(tokens, { 5: 400 });
    const items = splitIntoChunks({ segment: seg, source: "focus" });

    expect(items).toHaveLength(3);
    expect(items[0].text).toBe("Please confirm our meeting room booking");
    expect(items[1].text).toBe("early tomorrow morning with the front desk");
  });

  it("buildPracticePlan nối tuần tự nhiều câu", () => {
    const shortSeg = makeSegment(["Hello", "everyone", "today."]);
    const longSeg = {
      ...makeSegment(Array.from({ length: 14 }, (_, i) => `term${i + 1}`)),
      id: "s2",
    };
    const plan = buildPracticePlan([
      { segment: shortSeg, source: "missed" },
      { segment: longSeg, source: "focus" },
    ]);
    expect(plan.map((p) => p.key)).toEqual([
      "s1-full",
      "s2-chunk-0",
      "s2-chunk-1",
      "s2-full",
    ]);
  });
});
