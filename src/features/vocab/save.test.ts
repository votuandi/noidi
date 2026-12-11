import { describe, expect, it } from "vitest";
import { parseLookupBody, parseVocabBody } from "./save";

const cardBody = { slug: "standup-delay-b1", version: 1, term: " finished ", saved: true };
const selectionBody = {
  slug: "standup-delay-b1",
  version: 1,
  segmentId: "s1",
  fromWord: 2,
  toWord: 3,
  saved: true,
};
const lookupBody = {
  slug: "standup-delay-b1",
  version: 1,
  segmentId: "s1",
  fromWord: 0,
  toWord: 1,
  requestId: "req_12345678",
};

describe("parseVocabBody", () => {
  it("chấp nhận biến thể 4 khóa (pre-listen) và cắt khoảng trắng term", () => {
    expect(parseVocabBody(JSON.stringify(cardBody))).toEqual({
      kind: "card",
      slug: "standup-delay-b1",
      version: 1,
      term: "finished",
      saved: true,
    });
  });

  it("chấp nhận biến thể 6 khóa (chọn từ trên transcript)", () => {
    expect(parseVocabBody(JSON.stringify(selectionBody))).toEqual({
      kind: "selection",
      ...selectionBody,
    });
  });

  it("từ chối dữ liệu sai định dạng hoặc sai biên", () => {
    for (const v of [
      null,
      [],
      {},
      { ...cardBody, extra: 1 },
      { slug: cardBody.slug, version: 1, term: "a" },
      ...["", " ", "a".repeat(61), "a\nb", "a\u007fb"].map((term) => ({ ...cardBody, term })),
      ...[0, 1.5, "1"].map((version) => ({ ...cardBody, version })),
      { ...cardBody, saved: "true" },
      { ...cardBody, slug: "../bad" },
      { ...selectionBody, segmentId: "s0" },
      { ...selectionBody, segmentId: "bad" },
      { ...selectionBody, fromWord: -1 },
      { ...selectionBody, fromWord: 4, toWord: 2 },
      { ...selectionBody, extra: 1 },
    ]) {
      expect(parseVocabBody(JSON.stringify(v))).toBeNull();
    }
    expect(parseVocabBody("{")).toBeNull();
  });
});

describe("parseLookupBody", () => {
  it("chấp nhận body 6 khóa hợp lệ", () => {
    expect(parseLookupBody(JSON.stringify(lookupBody))).toEqual(lookupBody);
  });

  it("từ chối requestId ngắn, ký tự lạ, khóa thừa hoặc sai biên", () => {
    for (const v of [
      null,
      {},
      { ...lookupBody, extra: 1 },
      { ...lookupBody, requestId: "short" },
      { ...lookupBody, requestId: "a".repeat(65) },
      { ...lookupBody, requestId: "bad id!!" },
      { ...lookupBody, fromWord: 3, toWord: 1 },
      { ...lookupBody, segmentId: "0" },
      { ...lookupBody, slug: "BadSlug" },
    ]) {
      expect(parseLookupBody(JSON.stringify(v))).toBeNull();
    }
    expect(parseLookupBody("{")).toBeNull();
  });
});
