import { expect, it } from "vitest";
import { nextCaptionMode, parseCaptionMode, startsTurn, wordIndexAt } from "./captions";
it("cycles modes and rejects unknown storage values", () => {
  expect(nextCaptionMode("off")).toBe("en"); expect(nextCaptionMode("en")).toBe("bi"); expect(nextCaptionMode("bi")).toBe("off"); expect(parseCaptionMode("x", "en")).toBe("en");
});
it("uses half open word intervals and leaves gaps unhighlighted", () => {
  const words = [{s: 10, e: 20}, {s: 20, e: 30}, {s: 40, e: 50}];
  expect([10,20,30,35,50].map(ms => wordIndexAt(words,ms))).toEqual([0,1,-1,-1,-1]);
});
it("labels each speaker turn", () => { const segments = "AAB".split("").map(speaker => ({speaker})); expect([0,1,2].map(i => startsTurn(segments,i))).toEqual([true,false,true]); });
