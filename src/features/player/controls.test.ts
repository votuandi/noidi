import { describe, expect, it } from "vitest";
import { keyAction, loopRange, nextSpeed, parseSpeed, pressAB, segmentIndexAt } from "./controls";
const segments = [{ id: "1", speakerLabel: "A", startMs: 100, endMs: 500 }, { id: "2", speakerLabel: "B", startMs: 700, endMs: 1000 }];
describe("player controls", () => {
  it("cycles and validates speed", () => { expect(nextSpeed(1.25)).toBe(0.5); expect(parseSpeed("2")).toBe(1); });
  it("finds sentences across gaps and boundaries", () => { expect([200, 600, 0, 2000].map(ms => segmentIndexAt(segments, ms))).toEqual([0, 1, 0, 1]); expect(segmentIndexAt([], 0)).toBe(-1); });
  it("orders A–B and clears it", () => { const loop = pressAB({ kind: "pendingB", a: 1 }, 0); expect(loop).toEqual({ kind: "ab", a: 0, b: 1 }); expect(pressAB(loop, 0)).toEqual({ kind: "none" }); expect(loopRange({ kind: "sentence" }, segments, 1)).toEqual({ startMs: 700, endMs: 1000 }); });
  it("ignores editable targets and modifiers", () => {
    const event = { key: "s", ctrlKey: false, metaKey: false, altKey: false, target: null };
    for (const target of [{ tagName: "INPUT" }, { tagName: "INPUT", type: "range" }, { tagName: "TEXTAREA" }, { tagName: "SELECT" }, { isContentEditable: true }]) expect(keyAction({ ...event, target })).toBeNull();
    expect(keyAction({ ...event, ctrlKey: true })).toBeNull(); expect(keyAction(event)).toBe("speed"); expect(keyAction({ ...event, key: " " })).toBe("toggle");
  });
});

import { segmentsFromPayload } from "./controls";
it("extracts valid sorted timings without serializing transcript", () => {
  expect(segmentsFromPayload({ segments: [{ id: "b", speaker: "B", startMs: 700, endMs: 1000, text: "private" }, { id: "a", speaker: "A", startMs: 100, endMs: 500 }, { id: "skip", speaker: "A", startMs: 500, endMs: 500 }] })).toEqual(segments.map((segment, i) => ({ ...segment, id: i ? "b" : "a", speakerLabel: `Người nói ${i ? "B" : "A"}` })));
  for (const payload of [null, {}, { segments: [] }, { segments: [{ id: "x", speaker: "A", startMs: "0", endMs: 100 }] }]) expect(segmentsFromPayload(payload)).toBeNull();
});
