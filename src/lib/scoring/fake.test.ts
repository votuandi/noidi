import { describe, expect, it } from "vitest";
import { FakePronunciationAdapter } from "./fake";
import { encodeWav16kMono } from "./wav";

describe("FakePronunciationAdapter", () => {
  it("trả kết quả xác định đủ điểm tổng, 4 thành phần, từ và âm vị IPA", async () => {
    const adapter = new FakePronunciationAdapter();
    const wav = encodeWav16kMono(new Float32Array(16_000 * 2), 16_000);

    const first = await adapter.assess(wav, "Yesterday I fixed the login bug.", "en-US");
    const second = await adapter.assess(wav, "Yesterday I fixed the login bug.", "en-US");

    expect(first.provider).toBe("fake");
    expect(first.overall).toBe(second.overall);
    expect(first.accuracy).toBe(second.accuracy);
    expect(first.fluency).toBe(second.fluency);
    expect(first.completeness).toBe(100);
    expect(first.prosody).not.toBeNull();
    expect(first.audioSeconds).toBe(2);
    expect(first.words).toHaveLength(6);

    const fixedWord = first.words.find((w) => w.word === "fixed");
    expect(fixedWord?.errorType).toBe("mispronunciation");
    expect(fixedWord?.score).toBeLessThan(60);
    expect(fixedWord?.phonemes.length).toBeGreaterThan(0);
    expect(fixedWord?.startMs).not.toBeNull();
    expect(fixedWord?.endMs).not.toBeNull();
  });
});
