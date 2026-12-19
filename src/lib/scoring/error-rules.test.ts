import { describe, expect, it } from "vitest";
import {
  SAMPLE_ASSESSMENTS,
  countSentences,
  findOverlappingRules,
  matchErrorRules,
  normalizeMatchCondition,
  slugifyRuleTitle,
  validateErrorRuleInput,
  type ErrorRuleDraftInput,
  type VnErrorRuleRecord,
} from "./error-rules";

function makeValidInput(overrides: Partial<ErrorRuleDraftInput> = {}): ErrorRuleDraftInput {
  return {
    slug: "missing-final-s",
    priority: 10,
    match: {
      phonemes: ["s"],
      position: "final",
      errorType: "missing_sound",
      maxScore: 60,
    },
    titleVi: "Thiếu âm cuối /s/",
    explainVi: "Bạn hay bỏ quên âm /s/ ở cuối từ số nhiều hoặc động từ ngôi ba. Điều này dễ khiến người nghe nhầm nghĩa.",
    tipVi: "Khép răng cửa nhẹ và xì một luồng hơi ngắn ở cuối từ, không rung cổ họng.",
    minimalPairs: [
      {
        wordA: "work",
        ipaA: "/wɜːrk/",
        wordB: "works",
        ipaB: "/wɜːrks/",
        audioPathA: null,
        audioPathB: null,
      },
    ],
    drills: [
      { id: "d1", text: "He works on Tuesday.", audioPath: "error-rules/missing-final-s/d1.mp3" },
      { id: "d2", text: "This report takes ten minutes.", audioPath: "error-rules/missing-final-s/d2.mp3" },
      { id: "d3", text: "She tracks all client updates.", audioPath: "error-rules/missing-final-s/d3.mp3" },
    ],
    ...overrides,
  };
}

function makeRuleRecord(overrides: Partial<VnErrorRuleRecord> = {}): VnErrorRuleRecord {
  const base = makeValidInput();
  return {
    id: "rule-1",
    slug: base.slug,
    status: "approved",
    priority: base.priority ?? 10,
    match: base.match as VnErrorRuleRecord["match"],
    titleVi: base.titleVi,
    explainVi: base.explainVi,
    tipVi: base.tipVi,
    minimalPairs: base.minimalPairs,
    drills: base.drills,
    matches7d: 0,
    approvedAt: "2026-12-19T00:00:00Z",
    approvedByEmail: "admin@noidi.local",
    updatedAt: "2026-12-19T00:00:00Z",
    ...overrides,
  };
}

describe("error-rules schema & validation", () => {
  it("đếm số câu chính xác cho tiếng Việt", () => {
    expect(countSentences("")).toBe(0);
    expect(countSentences("Một câu không có dấu chấm")).toBe(1);
    expect(countSentences("Câu một. Câu hai!")).toBe(2);
    expect(countSentences("Câu một. Câu hai? Câu ba.")).toBe(3);
  });

  it("chuyển tiêu đề tiếng Việt sang slug kebab-case", () => {
    expect(slugifyRuleTitle("Thiếu âm cuối /s/")).toBe("thieu-am-cuoi-s");
    expect(slugifyRuleTitle("Đọc nhầm cụm phụ âm đầu")).toBe("doc-nham-cum-phu-am-dau");
  });

  it("chuẩn hóa biến thể ARPAbet/IPA trong match condition", () => {
    const res = normalizeMatchCondition({
      phonemes: ["SH", "/r/", "th", "iː"],
      position: "initial",
      errorType: "mispronunciation",
      maxScore: 60,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.phonemes).toEqual(["ʃ", "ɹ", "θ", "i"]);
    }
  });

  it("từ chối match condition sai schema", () => {
    expect(normalizeMatchCondition(null).ok).toBe(false);
    expect(
      normalizeMatchCondition({ phonemes: [], position: "final", errorType: "missing_sound" }).ok,
    ).toBe(false);
    expect(
      normalizeMatchCondition({
        phonemes: ["s"],
        position: "unknown",
        errorType: "missing_sound",
      }).ok,
    ).toBe(false);
    expect(
      normalizeMatchCondition({
        phonemes: ["s"],
        position: "final",
        errorType: "missing_sound",
        maxScore: 100,
      }).ok,
    ).toBe(false);
  });

  it("từ chối giải thích > 2 câu, < 3 câu luyện, thiếu cặp từ", () => {
    const tooManySentences = validateErrorRuleInput(
      makeValidInput({ explainVi: "Câu một rất dài. Câu hai cũng dài. Câu ba vượt giới hạn." }),
    );
    expect(tooManySentences.ok).toBe(false);
    if (!tooManySentences.ok) {
      expect(tooManySentences.fieldErrors.explainVi).toBeDefined();
    }

    const tooFewDrills = validateErrorRuleInput(
      makeValidInput({
        drills: [
          { id: "d1", text: "He works late.", audioPath: null },
          { id: "d2", text: "She sends notes.", audioPath: null },
        ],
      }),
    );
    expect(tooFewDrills.ok).toBe(false);
    if (!tooFewDrills.ok) {
      expect(tooFewDrills.fieldErrors.drills).toBeDefined();
    }

    const noPairs = validateErrorRuleInput(makeValidInput({ minimalPairs: [] }));
    expect(noPairs.ok).toBe(false);
    if (!noPairs.ok) {
      expect(noPairs.fieldErrors.minimalPairs).toBeDefined();
    }

    const samePair = validateErrorRuleInput(
      makeValidInput({
        minimalPairs: [{ wordA: "work", wordB: "Work", audioPathA: null, audioPathB: null }],
      }),
    );
    expect(samePair.ok).toBe(false);
  });
});

describe("findOverlappingRules", () => {
  const existing = [
    makeRuleRecord({
      id: "r-sh",
      titleVi: "Nhầm /ʃ/ đầu từ",
      match: { phonemes: ["ʃ"], position: "initial", errorType: "mispronunciation", maxScore: 60 },
    }),
    makeRuleRecord({
      id: "r-any-r",
      titleVi: "Âm /ɹ/ mọi vị trí",
      match: { phonemes: ["ɹ"], position: "any", errorType: "mispronunciation", maxScore: 60 },
    }),
  ];

  it("phát hiện trùng qua biến thể IPA (SH vs ʃ, r vs ɹ)", () => {
    const shOverlaps = findOverlappingRules(
      { phonemes: ["SH"], position: "initial", errorType: "mispronunciation", maxScore: 55 },
      existing,
    );
    expect(shOverlaps).toHaveLength(1);
    expect(shOverlaps[0]?.ruleId).toBe("r-sh");

    const rOverlaps = findOverlappingRules(
      { phonemes: ["r"], position: "initial", errorType: "mispronunciation", maxScore: 60 },
      existing,
    );
    expect(rOverlaps).toHaveLength(1);
    expect(rOverlaps[0]?.ruleId).toBe("r-any-r");
  });

  it("bỏ qua chính luật đang sửa và không cảnh báo khi khác cờ cụm phụ âm", () => {
    expect(
      findOverlappingRules(
        { phonemes: ["ʃ"], position: "initial", errorType: "mispronunciation", maxScore: 60 },
        existing,
        "r-sh",
      ),
    ).toHaveLength(0);

    expect(
      findOverlappingRules(
        {
          phonemes: ["ʃ"],
          position: "initial",
          errorType: "mispronunciation",
          maxScore: 60,
          inCluster: true,
        },
        existing,
      ),
    ).toHaveLength(0);
  });
});

describe("matchErrorRules", () => {
  const rules: VnErrorRuleRecord[] = [
    makeRuleRecord({
      id: "r-final-s",
      slug: "missing-final-s",
      priority: 10,
      match: { phonemes: ["s"], position: "final", errorType: "missing_sound", maxScore: 60 },
    }),
    makeRuleRecord({
      id: "r-init-th",
      slug: "initial-th",
      priority: 20,
      titleVi: "Nhầm âm /θ/ đầu từ",
      match: { phonemes: ["θ"], position: "initial", errorType: "mispronunciation", maxScore: 60 },
    }),
    makeRuleRecord({
      id: "r-final-cluster",
      slug: "final-consonant-cluster",
      priority: 15,
      titleVi: "Rút gọn cụm phụ âm cuối",
      match: {
        phonemes: ["*"],
        position: "final",
        errorType: "cluster_reduction",
        maxScore: 60,
        inCluster: true,
      },
    }),
    makeRuleRecord({
      id: "r-stress",
      slug: "word-stress-multi",
      priority: 30,
      titleVi: "Sai trọng âm từ nhiều âm tiết",
      match: { phonemes: ["*"], position: "any", errorType: "word_stress", maxScore: 65 },
    }),
  ];

  it("khớp thiếu /s/ cuối từ works trong mẫu 1", () => {
    const sample = SAMPLE_ASSESSMENTS[0]!.assessment;
    const hits = matchErrorRules(sample, [rules[0]!]);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.rule.slug).toBe("missing-final-s");
    expect(hits[0]?.evidence[0]?.word).toBe("works");
    expect(hits[0]?.evidence[0]?.score).toBe(18);
  });

  it("khớp /θ/ đầu từ think trong mẫu 2", () => {
    const sample = SAMPLE_ASSESSMENTS[1]!.assessment;
    const hits = matchErrorRules(sample, rules);
    expect(hits.map((h) => h.rule.slug)).toContain("initial-th");
  });

  it("khớp cụm phụ âm cuối fixed trong mẫu 3", () => {
    const sample = SAMPLE_ASSESSMENTS[2]!.assessment;
    const hits = matchErrorRules(sample, rules);
    expect(hits.map((h) => h.rule.slug)).toContain("final-consonant-cluster");
  });

  it("khớp sai trọng âm confirm trong mẫu 4", () => {
    const sample = SAMPLE_ASSESSMENTS[3]!.assessment;
    const hits = matchErrorRules(sample, rules);
    expect(hits.map((h) => h.rule.slug)).toContain("word-stress-multi");
  });

  it("trả mảng rỗng khi không có âm nào dưới ngưỡng", () => {
    const clean = {
      words: [
        {
          index: 0,
          word: "works",
          score: 92,
          errorType: "none" as const,
          startMs: 0,
          endMs: 400,
          phonemes: [
            { phoneme: "w", score: 92 },
            { phoneme: "ɝ", score: 90 },
            { phoneme: "k", score: 94 },
            { phoneme: "s", score: 91 },
          ],
        },
      ],
    };
    expect(matchErrorRules(clean, rules)).toEqual([]);
  });

  it("không crash khi gặp phần tử word null hoặc phoneme lỗi cấu trúc", () => {
    const malformed = {
      words: [
        null,
        { index: 1, word: "works", score: 40, errorType: "mispronunciation" },
        {
          index: 2,
          word: "works",
          score: 40,
          errorType: "mispronunciation",
          phonemes: [null, { phoneme: 123, score: 10 }],
        },
      ],
    } as unknown as { words: Parameters<typeof matchErrorRules>[0]["words"] };
    expect(() => matchErrorRules(malformed, rules)).not.toThrow();
    expect(matchErrorRules(malformed, rules)).toEqual([]);
  });

  it("từ chối audioPath chứa path traversal hoặc sai tiền tố", () => {
    const bad = validateErrorRuleInput({
      slug: "missing-final-s",
      priority: 10,
      match: { phonemes: ["s"], position: "final", errorType: "missing_sound", maxScore: 60 },
      titleVi: "Thiếu âm cuối /s/",
      explainVi: "Bạn thường bỏ sót âm /s/ ở cuối từ.",
      tipVi: "Khép răng nhẹ và bật luồng hơi ngắn ở cuối từ.",
      minimalPairs: [
        { wordA: "work", wordB: "works", audioPathA: "../secret.mp3", audioPathB: null },
      ],
      drills: [
        { id: "d1", text: "He works on Tuesday.", audioPath: null },
        { id: "d2", text: "She checks the docs.", audioPath: null },
        { id: "d3", text: "This takes five minutes.", audioPath: null },
      ],
    });
    expect(bad.ok).toBe(false);
  });
});
