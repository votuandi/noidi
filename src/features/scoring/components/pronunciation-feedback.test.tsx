import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AssessmentResult } from "../../../lib/scoring/types";
import type { ReferenceWordLike } from "../feedback";
import { PronunciationFeedback } from "./pronunciation-feedback";

function makeResult(overrides?: Partial<AssessmentResult>): AssessmentResult {
  return {
    provider: "fake",
    referenceText: "Could you send me",
    locale: "en-US",
    overall: 82,
    accuracy: 80,
    fluency: 84,
    completeness: 82,
    prosody: 80,
    latencyMs: 120,
    audioSeconds: 2.1,
    words: [
      {
        index: 0,
        word: "Could",
        score: 92,
        errorType: "none",
        startMs: 0,
        endMs: 250,
        phonemes: [
          { phoneme: "k", score: 95 },
          { phoneme: "ʊ", score: 90 },
          { phoneme: "d", score: 91 },
        ],
      },
      {
        index: 1,
        word: "you",
        score: 65,
        errorType: "none",
        startMs: 260,
        endMs: 420,
        phonemes: [
          { phoneme: "j", score: 70 },
          { phoneme: "u", score: 60 },
        ],
      },
      {
        index: 2,
        word: "send",
        score: 45,
        errorType: "mispronunciation",
        startMs: 430,
        endMs: 750,
        phonemes: [
          { phoneme: "s", score: 90 },
          { phoneme: "e", score: 82 },
          { phoneme: "n", score: 78 },
          { phoneme: "d", score: 28 },
        ],
      },
      {
        index: 3,
        word: "me",
        score: 0,
        errorType: "omission",
        startMs: null,
        endMs: null,
        phonemes: [],
      },
      {
        index: 4,
        word: "uh",
        score: 20,
        errorType: "insertion",
        startMs: 760,
        endMs: 900,
        phonemes: [],
      },
    ],
    ...overrides,
  };
}

const refWords: ReferenceWordLike[] = [
  { t: "Could", s: 0, e: 250, stress: false, weak: false, linkNext: false, ipa: "kʊd" },
  { t: "you", s: 250, e: 450, stress: false, weak: true, linkNext: false, ipa: "juː" },
  { t: "send", s: 450, e: 800, stress: true, weak: false, linkNext: false, ipa: "send" },
  { t: "me", s: 800, e: 1000, stress: false, weak: true, linkNext: false, ipa: "miː" },
];

describe("PronunciationFeedback", () => {
  it("render đủ 3 màu, bỏ sót gạch chân đứt, thừa mờ, nhãn a11y, chênh lệch điểm và tối đa 2 lỗi ưu tiên", () => {
    const html = renderToStaticMarkup(
      <PronunciationFeedback
        result={makeResult()}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
        previousScore={70}
        referenceAudioUrl="/audio/demo.mp3"
        referenceWords={refWords}
        userAudioUrl="blob:user-audio"
        passScore={75}
      />,
    );

    expect(html).toContain("82/100");
    expect(html).toContain("+12 so với lần trước");
    expect(html).toContain("Ngưỡng mặc định: ≥80 · ≥60");

    // 3 màu + bỏ sót gạch chân đứt + thừa mờ
    expect(html).toContain("text-good");
    expect(html).toContain("text-warn");
    expect(html).toContain("text-bad");
    expect(html).toContain("border-dashed");
    expect(html).toContain("opacity-60");

    // Nhãn sr-only cho người mù màu (AC 3)
    expect(html).toContain("(Tốt)");
    expect(html).toContain("(Cần chỉnh)");
    expect(html).toContain("(Sai)");
    expect(html).toContain("(Bỏ sót)");
    expect(html).toContain("(Từ thừa)");

    // Tối đa 2 lỗi ưu tiên theo đúng thứ tự
    expect(html).toContain("Lỗi cần sửa trước");
    expect(html).toContain("Thiếu từ");
    expect(html).toContain("Thiếu âm cuối");
    expect(html.match(/<li/g)?.length).toBe(2);
  });

  it("hiển thị thẻ chi tiết từ với IPA, âm vị kèm nhãn a11y và 2 nút nghe", () => {
    const html = renderToStaticMarkup(
      <PronunciationFeedback
        result={makeResult()}
        threshold={{ good: 70, warn: 50 }}
        levelKey="A2"
        referenceAudioUrl="/audio/demo.mp3"
        referenceWords={refWords}
        userAudioUrl="blob:user-audio"
        initialSelectedIndex={2}
      />,
    );

    expect(html).toContain("Ngưỡng A2: ≥70 · ≥50");
    expect(html).toContain("/send/");
    expect(html).toContain("/d/");
    expect(html).toContain("Nghe từ gốc");
    expect(html).toContain("Nghe từ của mình");
    expect(html).toContain('aria-label="Đóng chi tiết từ"');
  });

  it("không vỡ khi từ thiếu phonemes hoặc timestamp và hiển thị lời khen khi không có lỗi", () => {
    const clean = makeResult({
      overall: 94,
      words: [
        {
          index: 0,
          word: "Hello",
          score: 94,
          errorType: "none",
          startMs: null,
          endMs: null,
          phonemes: [],
        },
      ],
    });

    const html = renderToStaticMarkup(
      <PronunciationFeedback
        result={clean}
        threshold={{ good: 80, warn: 60 }}
        levelKey="B1"
        previousScore={null}
        initialSelectedIndex={0}
      />,
    );

    expect(html).not.toContain("so với lần trước");
    expect(html).toContain("Phát âm rõ ràng, chưa có lỗi nổi bật cần sửa.");
    expect(html).toContain("Không có dữ liệu âm vị chi tiết cho từ này.");
    expect(html).not.toContain("Nghe từ gốc");
    expect(html).not.toContain("Nghe từ của mình");
  });

  it("hiện thẻ mẹo sửa lỗi tiếng Việt khi result.matchedErrorRules có luật khớp", () => {
    const html = renderToStaticMarkup(
      <PronunciationFeedback
        result={makeResult({
          matchedErrorRules: [
            {
              ruleId: "rule-missing-s",
              slug: "missing-final-s",
              titleVi: "Thiếu âm cuối /s/",
              explainVi: "Tiếng Việt không có âm gió /s/ ở cuối từ.",
              tipVi: "Khép nhẹ hai hàm răng và đẩy hơi qua khe răng.",
              minimalPairs: [],
              drills: [],
              evidence: [
                { wordIndex: 1, word: "works", phoneme: "s", score: 18, position: "final" },
              ],
              lowestScore: 18,
            },
          ],
        })}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
      />,
    );

    expect(html).toContain("Mẹo sửa lỗi cho câu này");
    expect(html).toContain("Lỗi: thiếu âm cuối /s/");
    expect(html).toContain('<em lang="en" class="font-bold italic">works</em>');
  });

  it("không hiện thẻ mẹo sửa lỗi khi matchedErrorRules rỗng", () => {
    const html = renderToStaticMarkup(
      <PronunciationFeedback
        result={makeResult({ matchedErrorRules: [] })}
        threshold={{ good: 80, warn: 60 }}
        levelKey="default"
      />,
    );

    expect(html).not.toContain("Mẹo sửa lỗi cho câu này");
  });
});
