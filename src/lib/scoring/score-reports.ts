import type { LevelThreshold, ThresholdLevelKey } from "./thresholds";
import type { AssessmentResult, WordErrorType, WordScore } from "./types";

export const SCORE_REPORT_REASONS = [
  "correct_marked_wrong",
  "wrong_not_caught",
  "other",
] as const;

export type ScoreReportReason = (typeof SCORE_REPORT_REASONS)[number];

export const SCORE_REPORT_STATUSES = ["new", "reviewed"] as const;

export type ScoreReportStatus = (typeof SCORE_REPORT_STATUSES)[number];

export const SCORE_REPORT_SIGNED_URL_SECONDS = 900;
export const SCORE_REPORT_NOTE_MAX_LENGTH = 500;
export const SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH = 1000;
export const SCORE_REPORT_MAX_PHONEMES = 12;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AdminScoreReportSummary {
  id: string;
  attemptId: string;
  reason: string;
  note: string | null;
  status: ScoreReportStatus;
  adminNote: string | null;
  phonemes: string[];
  createdAt: string;
  reviewedAt: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
  lessonCefr: string | null;
  segmentId: string;
  referenceText: string;
  overall: number | null;
  hasRecording: boolean;
}

export interface AdminScoreReportDetail extends AdminScoreReportSummary {
  recordingUrl: string | null;
  assessment: AssessmentResult;
  threshold: LevelThreshold;
  levelKey: ThresholdLevelKey;
}

export interface ScoreReportFilters {
  status?: "all" | ScoreReportStatus;
  reason?: "all" | ScoreReportReason;
  phoneme?: string;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function isScoreReportReason(value: unknown): value is ScoreReportReason {
  return (
    typeof value === "string" &&
    (SCORE_REPORT_REASONS as readonly string[]).includes(value)
  );
}

export function isScoreReportStatus(value: unknown): value is ScoreReportStatus {
  return (
    typeof value === "string" &&
    (SCORE_REPORT_STATUSES as readonly string[]).includes(value)
  );
}

export function validateCreateScoreReportInput(raw: unknown):
  | {
      ok: true;
      value: { attemptId: string; reason: ScoreReportReason; note: string | null };
    }
  | { ok: false; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Dữ liệu gửi lên không hợp lệ." };
  }

  const record = raw as Record<string, unknown>;
  const rawAttemptId = typeof record.attemptId === "string" ? record.attemptId.trim() : "";
  if (!isUuid(rawAttemptId)) {
    return { ok: false, message: "Mã lượt chấm không hợp lệ." };
  }

  if (!isScoreReportReason(record.reason)) {
    return { ok: false, message: "Chọn một lý do báo cáo hợp lệ." };
  }

  let note: string | null = null;
  if (record.note !== undefined && record.note !== null) {
    if (typeof record.note !== "string") {
      return { ok: false, message: "Ghi chú không hợp lệ." };
    }
    const trimmed = record.note.trim();
    if (trimmed.length > SCORE_REPORT_NOTE_MAX_LENGTH) {
      return {
        ok: false,
        message: `Ghi chú không được vượt quá ${SCORE_REPORT_NOTE_MAX_LENGTH} ký tự.`,
      };
    }
    note = trimmed.length > 0 ? trimmed : null;
  }

  return {
    ok: true,
    value: {
      attemptId: rawAttemptId,
      reason: record.reason,
      note,
    },
  };
}

export function validateAdminUpdateScoreReportInput(raw: unknown):
  | {
      ok: true;
      value: { status: ScoreReportStatus; adminNote: string | null };
    }
  | { ok: false; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Dữ liệu cập nhật không hợp lệ." };
  }

  const record = raw as Record<string, unknown>;
  if (!isScoreReportStatus(record.status)) {
    return { ok: false, message: "Trạng thái báo cáo không hợp lệ." };
  }

  let adminNote: string | null = null;
  if (record.adminNote !== undefined && record.adminNote !== null) {
    if (typeof record.adminNote !== "string") {
      return { ok: false, message: "Ghi chú của admin không hợp lệ." };
    }
    const trimmed = record.adminNote.trim();
    if (trimmed.length > SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH) {
      return {
        ok: false,
        message: `Ghi chú không được vượt quá ${SCORE_REPORT_ADMIN_NOTE_MAX_LENGTH} ký tự.`,
      };
    }
    adminNote = trimmed.length > 0 ? trimmed : null;
  }

  return {
    ok: true,
    value: {
      status: record.status,
      adminNote,
    },
  };
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function parseStoredWords(raw: unknown): WordScore[] {
  if (!Array.isArray(raw)) return [];
  const out: WordScore[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.word !== "string") continue;

    const errorType: WordErrorType =
      obj.errorType === "mispronunciation" ||
      obj.errorType === "omission" ||
      obj.errorType === "insertion" ||
      obj.errorType === "none"
        ? obj.errorType
        : "none";

    const phonemes = Array.isArray(obj.phonemes)
      ? obj.phonemes
          .filter(
            (p): p is Record<string, unknown> =>
              Boolean(p && typeof p === "object" && !Array.isArray(p)),
          )
          .filter((p) => typeof p.phoneme === "string")
          .map((p) => ({
            phoneme: String(p.phoneme),
            score: toFiniteNumber(p.score),
          }))
      : [];

    out.push({
      index: toFiniteNumber(obj.index) ?? out.length,
      word: obj.word,
      score: toFiniteNumber(obj.score),
      errorType,
      startMs: toFiniteNumber(obj.startMs),
      endMs: toFiniteNumber(obj.endMs),
      phonemes,
    });
  }
  return out;
}

export function parseReferenceText(
  raw: unknown,
  words?: readonly WordScore[],
): string {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const ref = (raw as Record<string, unknown>).referenceText;
    if (typeof ref === "string" && ref.trim().length > 0) {
      return ref.trim();
    }
  }
  if (words && words.length > 0) {
    const joined = words
      .filter((w) => w.errorType !== "insertion")
      .map((w) => w.word.trim())
      .filter((w) => w.length > 0)
      .join(" ");
    if (joined.length > 0) return joined;
  }
  return "";
}

export function extractReportPhonemes(
  words: readonly WordScore[],
  goodThreshold = 80,
): string[] {
  const belowMap = new Map<string, { score: number; order: number }>();
  const allOrdered: string[] = [];
  const allSeen = new Set<string>();
  let order = 0;

  for (const word of words) {
    for (const entry of word.phonemes) {
      const symbol = entry.phoneme.trim();
      if (!symbol) continue;

      if (!allSeen.has(symbol)) {
        allSeen.add(symbol);
        allOrdered.push(symbol);
      }

      if (entry.score !== null && Number.isFinite(entry.score) && entry.score < goodThreshold) {
        const existing = belowMap.get(symbol);
        if (!existing) {
          belowMap.set(symbol, { score: entry.score, order: order++ });
        } else if (entry.score < existing.score) {
          belowMap.set(symbol, { score: entry.score, order: existing.order });
        }
      }
    }
  }

  if (belowMap.size > 0) {
    return Array.from(belowMap.entries())
      .sort((a, b) => a[1].score - b[1].score || a[1].order - b[1].order)
      .slice(0, SCORE_REPORT_MAX_PHONEMES)
      .map(([symbol]) => symbol);
  }

  return allOrdered.slice(0, SCORE_REPORT_MAX_PHONEMES);
}

export function isRecordingAvailable(
  audioPath: string | null,
  audioExpiresAt: string | Date | null,
  nowMs = Date.now(),
): boolean {
  if (typeof audioPath !== "string" || audioPath.trim().length === 0) {
    return false;
  }
  if (audioExpiresAt !== null && audioExpiresAt !== undefined) {
    const expiresMs =
      audioExpiresAt instanceof Date
        ? audioExpiresAt.getTime()
        : Date.parse(String(audioExpiresAt));
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      return false;
    }
  }
  return true;
}

export function filterScoreReports(
  items: readonly AdminScoreReportSummary[],
  filters: ScoreReportFilters,
): AdminScoreReportSummary[] {
  const statusFilter = filters.status && filters.status !== "all" ? filters.status : null;
  const reasonFilter = filters.reason && filters.reason !== "all" ? filters.reason : null;
  const phonemeFilter =
    filters.phoneme && filters.phoneme.trim().length > 0 && filters.phoneme !== "all"
      ? filters.phoneme.trim()
      : null;

  return items.filter((item) => {
    if (statusFilter && item.status !== statusFilter) return false;
    if (reasonFilter && item.reason !== reasonFilter) return false;
    if (phonemeFilter && !item.phonemes.includes(phonemeFilter)) return false;
    return true;
  });
}

export function collectAvailablePhonemes(
  items: readonly AdminScoreReportSummary[],
): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const raw of item.phonemes) {
      const symbol = raw.trim();
      if (!symbol) continue;
      counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([symbol]) => symbol);
}
