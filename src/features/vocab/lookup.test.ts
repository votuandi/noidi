import { describe, expect, it } from "vitest";
import {
  lookupFakeEnabled,
  lookupNetworkEnabled,
  normalizeTermKey,
  resolveTranscriptSelection,
} from "./lookup";

const SAMPLE_PAYLOAD = {
  id: "standup-delay-b1",
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 0,
      endMs: 4000,
      text: "We can't stand up until staging is ready, right?",
      words: [
        { t: "We", s: 0, e: 200, ipa: "/wiː/" },
        { t: "can’t", s: 220, e: 500, ipa: "/kænt/" },
        { t: "stand", s: 520, e: 900, ipa: "/stænd/" },
        { t: "up", s: 920, e: 1200, ipa: "/ʌp/" },
        { t: "until", s: 1220, e: 1600 },
        { t: "staging", s: 1620, e: 2200, ipa: "/ˈsteɪdʒɪŋ/" },
        { t: "is", s: 2220, e: 2400 },
        { t: "ready,", s: 2420, e: 2900, ipa: "/ˈredi/" },
        { t: "right?", s: 2920, e: 3400, ipa: "/raɪt/" },
      ],
    },
    {
      id: "s2",
      speaker: "B",
      startMs: 4100,
      endMs: 9000,
      text: "supercalifragilisticexpialidocious supercalifragilisticexpialidocious",
      words: [
        { t: "supercalifragilisticexpialidocious", s: 4100, e: 6000 },
        { t: "supercalifragilisticexpialidocious", s: 6100, e: 8500 },
      ],
    },
  ],
  vocab: [
    {
      term: "stand up",
      ipa: "/stænd ʌp/",
      vi: "Họp nhanh đầu ngày",
      segmentId: "s1",
      startMs: 520,
      endMs: 1200,
    },
    {
      term: "staging",
      ipa: "/ˈsteɪdʒɪŋ/",
      vi: "Môi trường thử nghiệm",
      segmentId: "s1",
      startMs: 1620,
      endMs: 2200,
    },
  ],
};

describe("normalizeTermKey", () => {
  it("chuẩn hóa dấu nháy cong, dấu câu rìa và khoảng trắng", () => {
    expect(normalizeTermKey("  “Can’t”   stand-up! ")).toBe("can't stand-up");
    expect(normalizeTermKey("ready,")).toBe("ready");
    expect(normalizeTermKey("...")).toBe("");
  });
});

describe("resolveTranscriptSelection", () => {
  it("giải quyết từ đơn và cắt dấu câu rìa", () => {
    const res = resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", 7, 7);
    expect(res).toEqual({
      segmentId: "s1",
      fromWord: 7,
      toWord: 7,
      term: "ready",
      termKey: "ready",
      isPhrase: false,
      wordStartMs: 2420,
      wordEndMs: 2900,
      sentenceStartMs: 0,
      sentenceEndMs: 4000,
      contextText: "We can't stand up until staging is ready, right?",
      payloadIpa: "/ˈredi/",
      approved: null,
    });
  });

  it("ưu tiên nghĩa đã duyệt cho cụm từ và ghép payloadIpa", () => {
    const res = resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", 2, 3);
    expect(res).not.toBeNull();
    expect(res?.term).toBe("stand up");
    expect(res?.termKey).toBe("stand up");
    expect(res?.isPhrase).toBe(true);
    expect(res?.payloadIpa).toBe("/stænd ʌp/");
    expect(res?.approved).toEqual({
      ipa: "/stænd ʌp/",
      meaningVi: "Họp nhanh đầu ngày",
    });
  });

  it("trả payloadIpa = null nếu có từ trong cụm thiếu ipa", () => {
    const res = resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", 3, 4);
    expect(res?.term).toBe("up until");
    expect(res?.payloadIpa).toBeNull();
  });

  it("từ chối cụm vượt 60 ký tự", () => {
    expect(resolveTranscriptSelection(SAMPLE_PAYLOAD, "s2", 0, 1)).toBeNull();
  });

  it("từ chối chỉ số ngoài biên hoặc segment không tồn tại", () => {
    expect(resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", -1, 0)).toBeNull();
    expect(resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", 3, 2)).toBeNull();
    expect(resolveTranscriptSelection(SAMPLE_PAYLOAD, "s1", 0, 99)).toBeNull();
    expect(resolveTranscriptSelection(SAMPLE_PAYLOAD, "s99", 0, 0)).toBeNull();
  });
});

describe("cờ env lookup", () => {
  it("đóng mặc định khi thiếu NOIDI_LOOKUP_ENABLED=1 hoặc thiếu OPENAI_API_KEY", () => {
    expect(lookupNetworkEnabled({})).toBe(false);
    expect(lookupNetworkEnabled({ NOIDI_LOOKUP_ENABLED: "0", OPENAI_API_KEY: "sk-test" })).toBe(false);
    expect(lookupNetworkEnabled({ NOIDI_LOOKUP_ENABLED: "true", OPENAI_API_KEY: "sk-test" })).toBe(false);
    expect(lookupNetworkEnabled({ NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "   " })).toBe(false);
    expect(lookupNetworkEnabled({ NOIDI_LOOKUP_ENABLED: "1", OPENAI_API_KEY: "sk-test" })).toBe(true);
  });

  it("chỉ bật fake khi NOIDI_LOOKUP_FAKE=1", () => {
    expect(lookupFakeEnabled({})).toBe(false);
    expect(lookupFakeEnabled({ NOIDI_LOOKUP_FAKE: "0" })).toBe(false);
    expect(lookupFakeEnabled({ NOIDI_LOOKUP_FAKE: "1" })).toBe(true);
  });
});
