import { describe, expect, it } from "vitest";
import type { WordScore } from "../../lib/scoring/types";
import {
  classifyPhonemeByThreshold,
  classifyWordByThreshold,
  formatScoreDelta,
  formatWordIpa,
  isConsonantPhoneme,
  matchReferenceWords,
  selectPriorityErrors,
  type ReferenceWordLike,
} from "./feedback";

function makeWord(partial: Partial<WordScore> & { word: string }): WordScore {
  return {
    index: 0,
    score: 85,
    errorType: "none",
    startMs: 0,
    endMs: 400,
    phonemes: [],
    ...partial,
  };
}

describe("scoring feedback", () => {
  it("classifyWordByThreshold phân loại đủ 5 trạng thái và đổi màu khi đổi ngưỡng kể cả mispronunciation", () => {
    const a2Default = { good: 70, warn: 50 };
    const a2Relaxed = { good: 60, warn: 40 };

    expect(
      classifyWordByThreshold(makeWord({ word: "hello", score: 75 }), a2Default),
    ).toBe("good");
    expect(
      classifyWordByThreshold(makeWord({ word: "send", score: 55, errorType: "mispronunciation" }), a2Default),
    ).toBe("warn");
    expect(
      classifyWordByThreshold(makeWord({ word: "send", score: 45, errorType: "mispronunciation" }), a2Default),
    ).toBe("bad");
    // Khi admin hạ ngưỡng A2 xuống 60/40, từ 45 điểm chuyển từ bad sang warn
    expect(
      classifyWordByThreshold(makeWord({ word: "send", score: 45, errorType: "mispronunciation" }), a2Relaxed),
    ).toBe("warn");
    expect(
      classifyWordByThreshold(makeWord({ word: "me", score: 0, errorType: "omission" }), a2Default),
    ).toBe("omission");
    expect(
      classifyWordByThreshold(makeWord({ word: "uh", score: 20, errorType: "insertion" }), a2Default),
    ).toBe("insertion");
  });

  it("classifyPhonemeByThreshold phân loại âm vị theo ngưỡng", () => {
    const t = { good: 80, warn: 60 };
    expect(classifyPhonemeByThreshold(80, t)).toBe("good");
    expect(classifyPhonemeByThreshold(60, t)).toBe("warn");
    expect(classifyPhonemeByThreshold(59, t)).toBe("bad");
    expect(classifyPhonemeByThreshold(null, t)).toBe("bad");
  });

  it("isConsonantPhoneme phân biệt phụ âm và nguyên âm IPA", () => {
    expect(isConsonantPhoneme("d")).toBe(true);
    expect(isConsonantPhoneme("tʃ")).toBe(true);
    expect(isConsonantPhoneme("θ")).toBe(true);
    expect(isConsonantPhoneme("s")).toBe(true);
    expect(isConsonantPhoneme("iː")).toBe(false);
    expect(isConsonantPhoneme("ə")).toBe(false);
    expect(isConsonantPhoneme("aɪ")).toBe(false);
    expect(isConsonantPhoneme("æ")).toBe(false);
  });

  it("selectPriorityErrors ưu tiên thiếu từ → thiếu âm cuối → sai âm → trọng âm và giới hạn tối đa 2 lỗi", () => {
    const threshold = { good: 80, warn: 60 };
    const words: WordScore[] = [
      // 4. Trọng âm: nhiều âm tiết, score < 80, không có âm < 60
      makeWord({
        index: 0,
        word: "tomorrow",
        score: 72,
        phonemes: [
          { phoneme: "t", score: 75 },
          { phoneme: "ə", score: 70 },
          { phoneme: "m", score: 76 },
          { phoneme: "ɑ", score: 68 },
          { phoneme: "r", score: 74 },
          { phoneme: "oʊ", score: 72 },
        ],
      }),
      // 3. Sai âm: âm giữa < 60, âm cuối là nguyên âm
      makeWord({
        index: 1,
        word: "three",
        score: 58,
        errorType: "mispronunciation",
        phonemes: [
          { phoneme: "θ", score: 35 },
          { phoneme: "r", score: 78 },
          { phoneme: "i", score: 85 },
        ],
      }),
      // 2. Thiếu âm cuối: phụ âm cuối < 60
      makeWord({
        index: 2,
        word: "send",
        score: 62,
        errorType: "mispronunciation",
        phonemes: [
          { phoneme: "s", score: 90 },
          { phoneme: "e", score: 85 },
          { phoneme: "n", score: 80 },
          { phoneme: "d", score: 28 },
        ],
      }),
      // 1. Thiếu từ
      makeWord({
        index: 3,
        word: "me",
        score: 0,
        errorType: "omission",
      }),
    ];

    const top2 = selectPriorityErrors(words, threshold);
    expect(top2).toHaveLength(2);
    expect(top2[0].kind).toBe("omission");
    expect(top2[0].word).toBe("me");
    expect(top2[1].kind).toBe("missing_final_sound");
    expect(top2[1].word).toBe("send");
    expect(top2[1].phoneme).toBe("d");

    // Khi bỏ thiếu từ, lấy thiếu âm cuối và sai âm
    const withoutOmission = selectPriorityErrors(words.slice(0, 3), threshold);
    expect(withoutOmission.map((e) => e.kind)).toEqual([
      "missing_final_sound",
      "mispronounced_phoneme",
    ]);

    // Khi chỉ còn sai âm và trọng âm
    const stressAndPhoneme = selectPriorityErrors(words.slice(0, 2), threshold);
    expect(stressAndPhoneme.map((e) => e.kind)).toEqual([
      "mispronounced_phoneme",
      "word_stress",
    ]);
  });

  it("selectPriorityErrors trả mảng rỗng khi câu phát âm tốt", () => {
    const threshold = { good: 80, warn: 60 };
    const clean = [
      makeWord({
        index: 0,
        word: "good",
        score: 92,
        phonemes: [
          { phoneme: "g", score: 90 },
          { phoneme: "ʊ", score: 94 },
          { phoneme: "d", score: 91 },
        ],
      }),
    ];
    expect(selectPriorityErrors(clean, threshold)).toEqual([]);
  });

  it("formatScoreDelta xử lý lần đầu, tăng, giảm, bằng nhau", () => {
    expect(formatScoreDelta(82, null)).toBeNull();
    expect(formatScoreDelta(82, undefined)).toBeNull();
    expect(formatScoreDelta(82, 70)).toEqual({
      delta: 12,
      direction: "up",
      label: "+12 so với lần trước",
    });
    expect(formatScoreDelta(65, 70)).toEqual({
      delta: -5,
      direction: "down",
      label: "-5 so với lần trước",
    });
    expect(formatScoreDelta(70.2, 69.8)).toEqual({
      delta: 0,
      direction: "same",
      label: "Bằng lần trước",
    });
  });

  it("matchReferenceWords bỏ qua insertion và khớp đúng từ gốc kể cả dấu câu", () => {
    const ref: ReferenceWordLike[] = [
      { t: "Could", s: 0, e: 250, stress: false, weak: false, linkNext: false, ipa: "kʊd" },
      { t: "you", s: 250, e: 450, stress: false, weak: true, linkNext: false, ipa: "juː" },
      { t: "send?", s: 450, e: 800, stress: true, weak: false, linkNext: false, ipa: "send" },
    ];
    const assessed: WordScore[] = [
      makeWord({ index: 0, word: "Could" }),
      makeWord({ index: 1, word: "uh", errorType: "insertion" }),
      makeWord({ index: 2, word: "you" }),
      makeWord({ index: 3, word: "send" }),
    ];

    const matched = matchReferenceWords(assessed, ref);
    expect(matched[0]?.t).toBe("Could");
    expect(matched[1]).toBeNull();
    expect(matched[2]?.t).toBe("you");
    expect(matched[3]?.t).toBe("send?");
  });

  it("formatWordIpa ưu tiên IPA từ referenceWord, fallback ghép phonemes", () => {
    const word = makeWord({
      word: "send",
      phonemes: [
        { phoneme: "s", score: 90 },
        { phoneme: "e", score: 85 },
        { phoneme: "n", score: 80 },
        { phoneme: "d", score: 40 },
      ],
    });
    const ref: ReferenceWordLike = {
      t: "send",
      s: 0,
      e: 300,
      stress: true,
      weak: false,
      linkNext: false,
      ipa: "ˈsend",
    };

    expect(formatWordIpa(word, ref)).toBe("/ˈsend/");
    expect(formatWordIpa(word, null)).toBe("/send/");
    expect(formatWordIpa(makeWord({ word: "hi", phonemes: [] }), null)).toBeNull();
  });
});
