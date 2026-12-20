import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SAMPLE_ASSESSMENTS,
  matchErrorRules,
  validateErrorRuleInput,
  type ErrorRuleDraftInput,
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
});
