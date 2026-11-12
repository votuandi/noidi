import { expect, it } from "vitest";
import { cardHint, clipRange, soundHints, sortCards, termSpan, vocabFromPayload, type VocabCard } from "./cards";
const words = (text: string) => text.split(" ").map((t, i) => ({ t, linkNext: false, s: i * 100 }));
it("sorts a copy by timing, segment order, then original order", () => {
  const card = (term: string, segmentId: string, startMs: number | null): VocabCard => ({ term, segmentId, startMs, endMs: startMs === null ? null : startMs + 100, ipa: "x", vi: "x" });
  const input = [card("missing", "s2", null), card("late", "s2", 300), card("first", "s1", 100), card("tie", "s2", 100), card("stable", "s2", 100), card("missing-first", "s1", null)];
  expect(sortCards(input, ["s1", "s2"]).map(x => x.term)).toEqual(["first", "tie", "stable", "late", "missing-first", "missing"]);
  expect(input[0].term).toBe("missing");
});
it("pads and clamps clips", () => {
  expect(clipRange({ startMs: 100, endMs: 500 }, 560)).toEqual({ startMs: 0, endMs: 560 });
  expect(clipRange({ startMs: 865, endMs: 1300 }, 2000)).toEqual({ startMs: 715, endMs: 1450 });
});
it("recognizes reductions despite case, punctuation and curly apostrophes", () => {
  expect(soundHints(words("I want to check"))).toEqual([{ from: 1, to: 2, text: "want to", hint: "wanna", kind: "reduction" }]);
  expect(soundHints(words("We're going to, um"))[0].hint).toBe("gonna");
  expect(soundHints(words("DON’T know!"))[0].hint).toBe("dunno");
  expect(soundHints(words("a lot of work"))[0].hint).toBe("a lotta");
});
it("links consecutive words and avoids overlapping reductions", () => {
  const linked = words("extra days"); linked[0].linkNext = true;
  expect(soundHints(linked)[0]).toEqual({ from: 0, to: 1, text: "extra days", hint: "extra‿days", kind: "linking" });
  const overlap = words("want to work"); overlap[0].linkNext = true; overlap[1].linkNext = true;
  expect(soundHints(overlap).map(h => h.kind)).toEqual(["reduction"]);
  expect(soundHints(words("just work"))).toEqual([]);
});
it("finds a multiword term and the nearest repeated occurrence", () => {
  const sentence = words("extra days and extra days");
  expect(termSpan("extra days", sentence, null)).toEqual({ from: 0, to: 1 });
  expect(termSpan("extra days", sentence, 310)).toEqual({ from: 3, to: 4 });
  expect(termSpan("missing", sentence, null)).toBeNull();
  expect(cardHint({ from: 0, to: 1 }, [{ from: 0, to: 1, text: "extra days", hint: "extra‿days", kind: "linking" }])).toBe("extra‿days");
  expect(cardHint(null, [])).toBeNull();
});
it("rejects malformed payload entries without reordering", () => {
  const valid = { term: "finished", ipa: "f", vi: "xong", segmentId: "s1", startMs: 865, endMs: 1300 };
  expect(vocabFromPayload({ vocab: [valid, null, { ...valid, term: "" }, { ...valid, term: "a".repeat(61) }, { ...valid, endMs: 1 }, { ...valid, startMs: null }, { ...valid, vi: 4 }] })).toEqual([valid]);
  expect(vocabFromPayload(null)).toEqual([]);
  expect(vocabFromPayload({ vocab: {} })).toEqual([]);
});
