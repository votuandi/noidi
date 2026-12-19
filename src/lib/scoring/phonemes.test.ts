import { describe, expect, it } from "vitest";
import { normalizePhonemeToIpa } from "./phonemes";

describe("normalizePhonemeToIpa", () => {
  it("chuyển ARPAbet (kể cả số trọng âm 0/1/2) sang IPA", () => {
    expect(normalizePhonemeToIpa("DH")).toBe("ð");
    expect(normalizePhonemeToIpa("TH")).toBe("θ");
    expect(normalizePhonemeToIpa("SH")).toBe("ʃ");
    expect(normalizePhonemeToIpa("ZH")).toBe("ʒ");
    expect(normalizePhonemeToIpa("CH")).toBe("tʃ");
    expect(normalizePhonemeToIpa("JH")).toBe("dʒ");
    expect(normalizePhonemeToIpa("NG")).toBe("ŋ");
    expect(normalizePhonemeToIpa("AA1")).toBe("ɑ");
    expect(normalizePhonemeToIpa("AH0")).toBe("ʌ");
    expect(normalizePhonemeToIpa("AE1")).toBe("æ");
    expect(normalizePhonemeToIpa("AO2")).toBe("ɔ");
    expect(normalizePhonemeToIpa("AW1")).toBe("aʊ");
    expect(normalizePhonemeToIpa("AY1")).toBe("aɪ");
    expect(normalizePhonemeToIpa("EH1")).toBe("ɛ");
    expect(normalizePhonemeToIpa("ER0")).toBe("ɝ");
    expect(normalizePhonemeToIpa("EY1")).toBe("eɪ");
    expect(normalizePhonemeToIpa("IH0")).toBe("ɪ");
    expect(normalizePhonemeToIpa("IY1")).toBe("i");
    expect(normalizePhonemeToIpa("OW1")).toBe("oʊ");
    expect(normalizePhonemeToIpa("OY1")).toBe("ɔɪ");
    expect(normalizePhonemeToIpa("UH1")).toBe("ʊ");
    expect(normalizePhonemeToIpa("UW1")).toBe("u");
    expect(normalizePhonemeToIpa("HH")).toBe("h");
  });

  it("chuyển SAPI Azure phổ biến sang IPA", () => {
    expect(normalizePhonemeToIpa("ax")).toBe("ə");
    expect(normalizePhonemeToIpa("dx")).toBe("ɾ");
    expect(normalizePhonemeToIpa("er")).toBe("ɝ");
    expect(normalizePhonemeToIpa("jh")).toBe("dʒ");
    expect(normalizePhonemeToIpa("r")).toBe("ɹ");
    expect(normalizePhonemeToIpa("g")).toBe("ɡ");
    expect(normalizePhonemeToIpa("y")).toBe("j");
  });

  it("giữ nguyên ký hiệu đã là IPA và bỏ dấu bao ngoài", () => {
    expect(normalizePhonemeToIpa("ð")).toBe("ð");
    expect(normalizePhonemeToIpa("tʃ")).toBe("tʃ");
    expect(normalizePhonemeToIpa("dʒ")).toBe("dʒ");
    expect(normalizePhonemeToIpa("/θ/")).toBe("θ");
    expect(normalizePhonemeToIpa(" [ə] ")).toBe("ə");
    expect(normalizePhonemeToIpa("   ")).toBe("");
  });
});
