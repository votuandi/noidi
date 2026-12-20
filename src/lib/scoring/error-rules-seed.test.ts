import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SAMPLE_ASSESSMENTS,
  countSentences,
  matchErrorRules,
  validateErrorRuleInput,
  type ErrorRuleDraftInput,
  type ValidatedErrorRuleInput,
  type VnErrorRuleRecord,
} from "./error-rules";

const SEED_PATH = path.resolve(process.cwd(), "db/seed/vn-error-rules.json");

describe("db/seed/vn-error-rules.json", () => {
  const rawRules = JSON.parse(fs.readFileSync(SEED_PATH, "utf8")) as ErrorRuleDraftInput[];

  it("có ít nhất 20 luật khởi đầu và không trùng slug", () => {
    expect(Array.isArray(rawRules)).toBe(true);
    expect(rawRules.length).toBeGreaterThanOrEqual(20);

    const slugs = rawRules.map((r) => r.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("100% luật trong file seed vượt qua validateErrorRuleInput()", () => {
    for (const rule of rawRules) {
      const result = validateErrorRuleInput(rule);
      expect(result.ok, `Luật ${rule.slug} lỗi: ${result.ok ? "" : result.message}`).toBe(true);
    }
  });

  it('khớp đúng luật missing-final-s với mẫu "works" thiếu /s/', () => {
    const records: VnErrorRuleRecord[] = rawRules.map((raw, idx) => {
      const validated = validateErrorRuleInput(raw);
      if (!validated.ok) throw new Error(validated.message);
      return {
        id: `seed-${idx + 1}`,
        slug: validated.value.slug,
        status: "approved",
        priority: validated.value.priority,
        match: validated.value.match,
        titleVi: validated.value.titleVi,
        explainVi: validated.value.explainVi,
        tipVi: validated.value.tipVi,
        minimalPairs: validated.value.minimalPairs,
        drills: validated.value.drills,
        matches7d: 0,
        approvedAt: "2026-12-19T00:00:00Z",
        approvedByEmail: null,
        updatedAt: "2026-12-19T00:00:00Z",
      };
    });

    const sample = SAMPLE_ASSESSMENTS[0]!.assessment;
    const hits = matchErrorRules(sample, records);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.rule.slug).toBe("missing-final-s");
  });

  it("phủ đủ mọi nhóm âm vị AC1 và đủ cấu trúc nội dung tiếng Việt trên từng luật", () => {
    const validated: ValidatedErrorRuleInput[] = rawRules.map((raw) => {
      const res = validateErrorRuleInput(raw);
      if (!res.ok) throw new Error(`${raw.slug}: ${res.message}`);
      return res.value;
    });

    // Mỗi luật có đúng 3 câu luyện, >= 1 cặp từ tối thiểu, giải thích <= 2 câu
    for (const rule of validated) {
      expect(rule.drills.length, `${rule.slug} phải có đúng 3 câu luyện`).toBe(3);
      expect(rule.minimalPairs.length, `${rule.slug} phải có ít nhất 1 cặp từ tối thiểu`).toBeGreaterThanOrEqual(1);
      expect(countSentences(rule.explainVi), `${rule.slug} giải thích vượt quá 2 câu`).toBeLessThanOrEqual(2);
    }

    const hasFinalPhoneme = (ph: string) =>
      validated.some(
        (r) =>
          (r.match.position === "final" || r.match.position === "any") &&
          r.match.phonemes.includes(ph),
      );

    for (const finalPh of ["s", "z", "t", "d", "k", "v", "l"]) {
      expect(hasFinalPhoneme(finalPh), `Thiếu luật âm cuối /${finalPh}/`).toBe(true);
    }

    expect(
      validated.some((r) => r.match.errorType === "cluster_reduction"),
      "Thiếu luật cụm phụ âm (cluster_reduction)",
    ).toBe(true);

    for (const consonant of ["θ", "ð", "ʃ", "ʒ", "dʒ"]) {
      expect(
        validated.some((r) => r.match.phonemes.includes(consonant)),
        `Thiếu luật cho phụ âm /${consonant}/`,
      ).toBe(true);
    }

    expect(
      validated.some(
        (r) => r.match.phonemes.includes("ɹ") && r.match.position === "initial",
      ),
      "Thiếu luật /ɹ/ đầu từ",
    ).toBe(true);

    for (const vowelPair of [
      ["i", "ɪ"],
      ["u", "ʊ"],
      ["æ", "ɛ"],
    ] as const) {
      expect(
        validated.some((r) =>
          vowelPair.every((v) => r.match.phonemes.includes(v)),
        ),
        `Thiếu luật nguyên âm dài–ngắn /${vowelPair[0]}/–/${vowelPair[1]}/`,
      ).toBe(true);
    }

    expect(
      validated.some((r) => r.match.errorType === "word_stress"),
      "Thiếu luật trọng âm từ (word_stress)",
    ).toBe(true);
  });
});
