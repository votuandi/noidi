import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchedErrorRule, VnErrorRuleRecord } from "./error-rules";

const { withUserMock, systemMock } = vi.hoisted(() => ({
  withUserMock: vi.fn(),
  systemMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("../db", () => ({
  withUser: withUserMock,
  system: systemMock,
}));

import {
  loadApprovedErrorRules,
  matchApprovedErrorRulesForAssessment,
  recordErrorRuleMatches,
  toMatchedErrorRuleView,
} from "./error-rules-server";

const LEARNER = { id: "user-1", role: "learner" as const };
const ADMIN = { id: "admin-1", role: "admin" as const };

function sampleRuleRecord(overrides: Partial<VnErrorRuleRecord> = {}): VnErrorRuleRecord {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    slug: "missing-final-s",
    status: "approved",
    priority: 10,
    match: {
      phonemes: ["s"],
      position: "final",
      errorType: "missing_sound",
      maxScore: 60,
    },
    titleVi: "Thiếu âm cuối /s/",
    explainVi: "Tiếng Việt không có âm gió /s/ ở cuối từ nên người học thường bỏ qua.",
    tipVi: "Khép nhẹ hai hàm răng, đẩy luồng hơi mảnh qua khe răng tạo tiếng xì nhẹ ở cuối từ.",
    minimalPairs: [
      {
        wordA: "work",
        ipaA: "/wɜːrk/",
        wordB: "works",
        ipaB: "/wɜːrks/",
        audioPathA: "error-rules/missing-final-s/pair0-a-0123456789.mp3",
        audioPathB: "error-rules/missing-final-s/pair0-b-abcdef0123.mp3",
      },
    ],
    drills: [
      {
        id: "d1",
        text: "He works on the budget every Monday.",
        targetWord: "works",
        audioPath: "error-rules/missing-final-s/d1-1122334455.mp3",
      },
    ],
    matches7d: 0,
    approvedAt: "2026-04-01T00:00:00.000Z",
    approvedByEmail: null,
    updatedAt: "2026-04-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("error-rules-server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("toMatchedErrorRuleView", () => {
    it("chuyển audioPath hợp lệ sang /media/lessons/... và giữ đủ trường", () => {
      const matched: MatchedErrorRule = {
        rule: sampleRuleRecord(),
        evidence: [
          { wordIndex: 1, word: "works", phoneme: "s", score: 18, position: "final" },
        ],
        lowestScore: 18,
      };

      const view = toMatchedErrorRuleView(matched);

      expect(view.ruleId).toBe("11111111-1111-1111-1111-111111111111");
      expect(view.slug).toBe("missing-final-s");
      expect(view.minimalPairs[0]).toEqual({
        wordA: "work",
        ipaA: "/wɜːrk/",
        wordB: "works",
        ipaB: "/wɜːrks/",
        audioUrlA: "/media/lessons/error-rules/missing-final-s/pair0-a-0123456789.mp3",
        audioUrlB: "/media/lessons/error-rules/missing-final-s/pair0-b-abcdef0123.mp3",
      });
      expect(view.drills[0]).toEqual({
        id: "d1",
        text: "He works on the budget every Monday.",
        targetWord: "works",
        audioUrl: "/media/lessons/error-rules/missing-final-s/d1-1122334455.mp3",
      });
      expect(view.evidence).toHaveLength(1);
      expect(view.lowestScore).toBe(18);
    });

    it("lọc bỏ mọi audioPath độc hại hoặc ngoài prefix error-rules thành null", () => {
      const matched: MatchedErrorRule = {
        rule: sampleRuleRecord({
          minimalPairs: [
            {
              wordA: "work",
              wordB: "works",
              audioPathA: "../secret.mp3",
              audioPathB: "https://evil.example/works.mp3",
            },
          ],
          drills: [
            { id: "d1", text: "He works.", audioPath: "/etc/passwd" },
            { id: "d2", text: "She talks.", audioPath: "other-folder/file.mp3" },
            { id: "d3", text: "It helps.", audioPath: null },
          ],
        }),
        evidence: [{ wordIndex: 1, word: "works", phoneme: "s", score: 20, position: "final" }],
        lowestScore: 20,
      };

      const view = toMatchedErrorRuleView(matched);

      expect(view.minimalPairs[0]?.audioUrlA).toBeNull();
      expect(view.minimalPairs[0]?.audioUrlB).toBeNull();
      expect(view.drills.map((d) => d.audioUrl)).toEqual([null, null, null]);
    });
  });

  describe("loadApprovedErrorRules", () => {
    it("chỉ đọc luật có status = 'approved' kể cả khi user là admin", async () => {
      const queryMock = vi.fn().mockResolvedValue([
        {
          id: "11111111-1111-1111-1111-111111111111",
          slug: "missing-final-s",
          status: "approved",
          priority: 10,
          match: { phonemes: ["s"], position: "final", errorType: "missing_sound", maxScore: 60 },
          title_vi: "Thiếu âm cuối /s/",
          explain_vi: "Giải thích ngắn.",
          tip_vi: "Mẹo đặt lưỡi và môi.",
          minimal_pairs: [
            {
              wordA: "work",
              wordB: "works",
              audioPathA: "error-rules/missing-final-s/pair0-a-0123456789.mp3",
              audioPathB: null,
            },
          ],
          drills: [{ id: "d1", text: "He works.", targetWord: "works", audioPath: null }],
          approved_at: "2026-04-01T00:00:00.000Z",
          updated_at: "2026-04-01T00:00:00.000Z",
        },
        {
          // Dòng match lỗi phải bị bỏ qua an toàn
          id: "22222222-2222-2222-2222-222222222222",
          slug: "broken-rule",
          status: "approved",
          priority: 20,
          match: { invalid: true },
          title_vi: "Lỗi hỏng",
          explain_vi: "Giải thích.",
          tip_vi: "Mẹo.",
          minimal_pairs: [],
          drills: [],
          approved_at: null,
          updated_at: "2026-04-01T00:00:00.000Z",
        },
      ]);
      withUserMock.mockImplementationOnce(async (_user, fn) => fn({ query: queryMock }));

      const rules = await loadApprovedErrorRules(ADMIN);

      expect(withUserMock).toHaveBeenCalledWith(ADMIN, expect.any(Function));
      const sql = String(queryMock.mock.calls[0]?.[0] ?? "");
      expect(sql.toLowerCase()).toContain("where status = 'approved'");
      expect(rules).toHaveLength(1);
      expect(rules[0]?.slug).toBe("missing-final-s");
    });
  });

  describe("matchApprovedErrorRulesForAssessment", () => {
    it("khớp luật missing-final-s với từ works bị bỏ /s/", async () => {
      const queryMock = vi.fn().mockResolvedValue([
        {
          id: "11111111-1111-1111-1111-111111111111",
          slug: "missing-final-s",
          status: "approved",
          priority: 10,
          match: { phonemes: ["s"], position: "final", errorType: "missing_sound", maxScore: 60 },
          title_vi: "Thiếu âm cuối /s/",
          explain_vi: "Giải thích ngắn.",
          tip_vi: "Mẹo đặt lưỡi và môi.",
          minimal_pairs: [
            {
              wordA: "work",
              wordB: "works",
              audioPathA: "error-rules/missing-final-s/pair0-a-0123456789.mp3",
              audioPathB: "error-rules/missing-final-s/pair0-b-abcdef0123.mp3",
            },
          ],
          drills: [
            {
              id: "d1",
              text: "He works on Monday.",
              targetWord: "works",
              audioPath: "error-rules/missing-final-s/d1-1122334455.mp3",
            },
          ],
          approved_at: "2026-04-01T00:00:00.000Z",
          updated_at: "2026-04-01T00:00:00.000Z",
        },
      ]);
      withUserMock.mockImplementationOnce(async (_user, fn) => fn({ query: queryMock }));

      const matched = await matchApprovedErrorRulesForAssessment(
        LEARNER,
        {
          words: [
            {
              index: 0,
              word: "He",
              score: 95,
              errorType: "none",
              startMs: 0,
              endMs: 200,
              phonemes: [
                { phoneme: "h", score: 94 },
                { phoneme: "i", score: 96 },
              ],
            },
            {
              index: 1,
              word: "works",
              score: 52,
              errorType: "mispronunciation",
              startMs: 220,
              endMs: 650,
              phonemes: [
                { phoneme: "w", score: 90 },
                { phoneme: "ɝ", score: 85 },
                { phoneme: "k", score: 70 },
                { phoneme: "s", score: 18 },
              ],
            },
          ],
        },
        { threshold: { good: 80, warn: 60 }, limit: 2 },
      );

      expect(matched).toHaveLength(1);
      expect(matched[0]?.slug).toBe("missing-final-s");
      expect(matched[0]?.evidence[0]?.word).toBe("works");
      expect(matched[0]?.drills[0]?.audioUrl).toBe(
        "/media/lessons/error-rules/missing-final-s/d1-1122334455.mp3",
      );
    });

    it("trả mảng rỗng và không gọi DB khi words rỗng", async () => {
      const matched = await matchApprovedErrorRulesForAssessment(LEARNER, { words: [] });
      expect(matched).toEqual([]);
      expect(withUserMock).not.toHaveBeenCalled();
    });
  });

  describe("recordErrorRuleMatches", () => {
    it("gộp trùng rule_id trong cùng 1 câu và chỉ ghi rule_id ẩn danh", async () => {
      const queryMock = vi.fn().mockResolvedValue([]);
      systemMock.mockImplementationOnce(async (fn) => fn({ query: queryMock }));

      await recordErrorRuleMatches([
        "11111111-1111-1111-1111-111111111111",
        "11111111-1111-1111-1111-111111111111",
        "22222222-2222-2222-2222-222222222222",
      ]);

      expect(systemMock).toHaveBeenCalledTimes(1);
      const [sql, params] = queryMock.mock.calls[0] ?? [];
      expect(String(sql).toLowerCase()).toContain("vn_error_rule_match_log (rule_id)");
      expect(String(sql).toLowerCase()).not.toContain("user_id");
      expect(params).toEqual([
        [
          "11111111-1111-1111-1111-111111111111",
          "22222222-2222-2222-2222-222222222222",
        ],
      ]);
    });

    it("không gọi DB khi danh sách ruleIds rỗng", async () => {
      await recordErrorRuleMatches([]);
      await recordErrorRuleMatches(["", "   "]);
      expect(systemMock).not.toHaveBeenCalled();
    });
  });
});
