import { describe, expect, it } from "vitest";
import {
  collectAvailablePhonemes,
  extractReportPhonemes,
  filterScoreReports,
  isRecordingAvailable,
  parseReferenceText,
  parseStoredWords,
  SCORE_REPORT_SIGNED_URL_SECONDS,
  validateAdminUpdateScoreReportInput,
  validateCreateScoreReportInput,
  type AdminScoreReportSummary,
} from "./score-reports";
import type { WordScore } from "./types";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

function makeWord(word: string, phonemes: Array<{ phoneme: string; score: number | null }>): WordScore {
  return {
    index: 0,
    word,
    score: 75,
    errorType: "none",
    startMs: 0,
    endMs: 400,
    phonemes,
  };
}

function makeSummary(overrides: Partial<AdminScoreReportSummary> = {}): AdminScoreReportSummary {
  return {
    id: SAMPLE_UUID,
    attemptId: "22222222-2222-4222-8222-222222222222",
    reason: "correct_marked_wrong",
    note: null,
    status: "new",
    adminNote: null,
    phonemes: ["θ", "s"],
    createdAt: "2026-12-20T09:00:00.000Z",
    reviewedAt: null,
    lessonId: "33333333-3333-4333-8333-333333333333",
    lessonTitle: "Standup Delay",
    lessonCefr: "B1",
    segmentId: "s1",
    referenceText: "Thanks for the update.",
    overall: 74,
    hasRecording: true,
    ...overrides,
  };
}

describe("score-reports pure helpers", () => {
  it("keeps signed URL TTL <= 1 hour", () => {
    expect(SCORE_REPORT_SIGNED_URL_SECONDS).toBe(900);
    expect(SCORE_REPORT_SIGNED_URL_SECONDS).toBeLessThanOrEqual(3600);
  });

  describe("validateCreateScoreReportInput", () => {
    it("accepts valid payload and strips extra admin fields", () => {
      const res = validateCreateScoreReportInput({
        attemptId: ` ${SAMPLE_UUID} `,
        reason: "correct_marked_wrong",
        note: "  Tôi đọc rõ âm cuối  ",
        status: "reviewed",
        adminNote: "spoofed",
      });
      expect(res).toEqual({
        ok: true,
        value: {
          attemptId: SAMPLE_UUID,
          reason: "correct_marked_wrong",
          note: "Tôi đọc rõ âm cuối",
        },
      });
    });

    it("normalizes empty/whitespace note to null", () => {
      const res = validateCreateScoreReportInput({
        attemptId: SAMPLE_UUID,
        reason: "other",
        note: "   ",
      });
      expect(res).toEqual({
        ok: true,
        value: { attemptId: SAMPLE_UUID, reason: "other", note: null },
      });
    });

    it("rejects invalid UUID, invalid reason, and overly long note", () => {
      expect(validateCreateScoreReportInput(null).ok).toBe(false);
      expect(
        validateCreateScoreReportInput({ attemptId: "not-a-uuid", reason: "other" }).ok,
      ).toBe(false);
      expect(
        validateCreateScoreReportInput({ attemptId: SAMPLE_UUID, reason: "unknown" }).ok,
      ).toBe(false);
      expect(
        validateCreateScoreReportInput({
          attemptId: SAMPLE_UUID,
          reason: "wrong_not_caught",
          note: "a".repeat(501),
        }).ok,
      ).toBe(false);
    });
  });

  describe("validateAdminUpdateScoreReportInput", () => {
    it("accepts valid status and trimmed adminNote", () => {
      const res = validateAdminUpdateScoreReportInput({
        status: "reviewed",
        adminNote: "  Đã nghe lại  ",
      });
      expect(res).toEqual({
        ok: true,
        value: { status: "reviewed", adminNote: "Đã nghe lại" },
      });
    });

    it("rejects invalid status and note > 1000 chars", () => {
      expect(
        validateAdminUpdateScoreReportInput({ status: "closed", adminNote: null }).ok,
      ).toBe(false);
      expect(
        validateAdminUpdateScoreReportInput({
          status: "new",
          adminNote: "x".repeat(1001),
        }).ok,
      ).toBe(false);
    });
  });

  describe("parseStoredWords & parseReferenceText", () => {
    it("parses stored word JSON safely and extracts reference text", () => {
      const words = parseStoredWords([
        {
          index: 0,
          word: "Thanks",
          score: 62,
          errorType: "mispronunciation",
          startMs: 100,
          endMs: 420,
          phonemes: [
            { phoneme: "θ", score: 45 },
            { phoneme: "æ", score: 88 },
          ],
        },
        { bad: true },
      ]);
      expect(words).toHaveLength(1);
      expect(words[0]?.phonemes).toEqual([
        { phoneme: "θ", score: 45 },
        { phoneme: "æ", score: 88 },
      ]);
      expect(parseReferenceText({ referenceText: " Thanks a lot " }, words)).toBe(
        "Thanks a lot",
      );
      expect(parseReferenceText({}, words)).toBe("Thanks");
    });
  });

  describe("extractReportPhonemes", () => {
    it("prioritizes phonemes below threshold ordered by lowest score first and deduplicates", () => {
      const words: WordScore[] = [
        makeWord("thanks", [
          { phoneme: "θ", score: 52 },
          { phoneme: "s", score: 40 },
          { phoneme: "æ", score: 92 },
        ]),
        makeWord("this", [
          { phoneme: "θ", score: 30 },
          { phoneme: "ɪ", score: 85 },
        ]),
      ];
      expect(extractReportPhonemes(words, 80)).toEqual(["θ", "s"]);
    });

    it("falls back to appearing phonemes when none are below threshold and caps at 12", () => {
      const many = Array.from({ length: 15 }, (_, i) => ({
        phoneme: `p${i}`,
        score: 95,
      }));
      const result = extractReportPhonemes([makeWord("long", many)], 80);
      expect(result).toHaveLength(12);
      expect(result[0]).toBe("p0");
      expect(result[11]).toBe("p11");
    });
  });

  describe("isRecordingAvailable", () => {
    const now = Date.parse("2026-12-20T10:00:00.000Z");

    it("returns true when path is present and not expired", () => {
      expect(
        isRecordingAvailable("u1/a.wav", "2026-12-25T10:00:00.000Z", now),
      ).toBe(true);
      expect(isRecordingAvailable("u1/a.wav", null, now)).toBe(true);
    });

    it("returns false when path is missing or expired", () => {
      expect(isRecordingAvailable(null, "2026-12-25T10:00:00.000Z", now)).toBe(false);
      expect(isRecordingAvailable("   ", "2026-12-25T10:00:00.000Z", now)).toBe(false);
      expect(
        isRecordingAvailable("u1/a.wav", "2026-12-20T09:59:59.000Z", now),
      ).toBe(false);
      expect(isRecordingAvailable("u1/a.wav", "not-a-date", now)).toBe(false);
    });
  });

  describe("filterScoreReports & collectAvailablePhonemes", () => {
    const items: AdminScoreReportSummary[] = [
      makeSummary({ id: "1", status: "new", reason: "correct_marked_wrong", phonemes: ["θ", "s"] }),
      makeSummary({ id: "2", status: "reviewed", reason: "wrong_not_caught", phonemes: ["s", "r"] }),
      makeSummary({ id: "3", status: "new", reason: "other", phonemes: ["s"] }),
    ];

    it("filters by status, reason, and phoneme", () => {
      expect(filterScoreReports(items, { status: "new" }).map((i) => i.id)).toEqual(["1", "3"]);
      expect(
        filterScoreReports(items, { reason: "wrong_not_caught" }).map((i) => i.id),
      ).toEqual(["2"]);
      expect(filterScoreReports(items, { phoneme: "θ" }).map((i) => i.id)).toEqual(["1"]);
      expect(
        filterScoreReports(items, { status: "new", phoneme: "s" }).map((i) => i.id),
      ).toEqual(["1", "3"]);
    });

    it("collects unique phonemes sorted by frequency desc", () => {
      expect(collectAvailablePhonemes(items)).toEqual(["s", "r", "θ"]);
    });
  });
});
