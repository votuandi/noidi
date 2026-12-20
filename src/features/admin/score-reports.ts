import "server-only";

import { requireAdmin } from "../../lib/auth/session";
import { withUser } from "../../lib/db";
import {
  isRecordingAvailable,
  isScoreReportStatus,
  isUuid,
  parseReferenceText,
  parseStoredWords,
  SCORE_REPORT_SIGNED_URL_SECONDS,
  type AdminScoreReportDetail,
  type AdminScoreReportSummary,
  type ScoreReportStatus,
} from "../../lib/scoring/score-reports";
import {
  getActiveSpeechThresholds,
  isCefrLevel,
  resolveThresholdsForLevel,
} from "../../lib/scoring/thresholds";
import type { AssessmentResult, SpeechProviderName } from "../../lib/scoring/types";
import { createRecordingSignedUrl } from "../../lib/storage/recordings";

interface ScoreReportRow {
  id: string;
  attempt_id: string;
  attempt_user_id: string;
  reason: string;
  note: string | null;
  status: string;
  admin_note: string | null;
  phonemes: string[] | null;
  created_at: string | Date;
  reviewed_at: string | Date | null;
  lesson_id: string | null;
  lesson_title: string | null;
  lesson_cefr: string | null;
  segment_id: string;
  audio_path: string | null;
  audio_expires_at: string | Date | null;
  overall: number | string | null;
  accuracy: number | string | null;
  fluency: number | string | null;
  completeness: number | string | null;
  prosody: number | string | null;
  words: unknown;
  raw: unknown;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toNullableIso(value: string | Date | null): string | null {
  return value === null ? null : toIsoString(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizePhonemes(raw: string[] | null): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function mapSummary(row: ScoreReportRow, nowMs: number): AdminScoreReportSummary {
  const words = parseStoredWords(row.words);
  const status: ScoreReportStatus = isScoreReportStatus(row.status)
    ? row.status
    : "new";

  return {
    id: row.id,
    attemptId: row.attempt_id,
    reason: row.reason,
    note: row.note,
    status,
    adminNote: row.admin_note,
    phonemes: normalizePhonemes(row.phonemes),
    createdAt: toIsoString(row.created_at),
    reviewedAt: toNullableIso(row.reviewed_at),
    lessonId: row.lesson_id,
    lessonTitle: row.lesson_title,
    lessonCefr: row.lesson_cefr,
    segmentId: row.segment_id,
    referenceText: parseReferenceText(row.raw, words),
    overall: toFiniteNumber(row.overall),
    hasRecording: isRecordingAvailable(row.audio_path, row.audio_expires_at, nowMs),
  };
}

function buildAssessmentFromRow(row: ScoreReportRow): AssessmentResult {
  const words = parseStoredWords(row.words);
  const rawObj =
    row.raw && typeof row.raw === "object" && !Array.isArray(row.raw)
      ? (row.raw as Record<string, unknown>)
      : {};

  const provider: SpeechProviderName =
    rawObj.provider === "azure" || rawObj.provider === "fake"
      ? rawObj.provider
      : "azure";

  const locale =
    typeof rawObj.locale === "string" && rawObj.locale.trim().length > 0
      ? rawObj.locale.trim()
      : "en-US";

  return {
    provider,
    referenceText: parseReferenceText(row.raw, words),
    locale,
    overall: toFiniteNumber(row.overall) ?? 0,
    accuracy: toFiniteNumber(row.accuracy) ?? 0,
    fluency: toFiniteNumber(row.fluency) ?? 0,
    completeness: toFiniteNumber(row.completeness) ?? 0,
    prosody: toFiniteNumber(row.prosody),
    words,
    latencyMs: toFiniteNumber(rawObj.latencyMs) ?? 0,
    audioSeconds: toFiniteNumber(rawObj.audioSeconds) ?? 0,
    attemptId: row.attempt_id,
  };
}

const REPORT_SELECT_SQL = `
  select
    r.id,
    r.attempt_id,
    a.user_id as attempt_user_id,
    r.reason,
    r.note,
    r.status,
    r.admin_note,
    r.phonemes,
    r.created_at,
    r.reviewed_at,
    a.lesson_id,
    l.title as lesson_title,
    l.cefr as lesson_cefr,
    a.segment_id,
    a.audio_path,
    a.audio_expires_at,
    a.overall,
    a.accuracy,
    a.fluency,
    a.completeness,
    a.prosody,
    a.words,
    a.raw
  from public.score_report r
  join public.speech_attempt a on a.id = r.attempt_id
  left join public.lesson l on l.id = a.lesson_id
`;

export async function listAdminScoreReports(
  nowMs?: number,
): Promise<AdminScoreReportSummary[]> {
  const admin = await requireAdmin("/admin/score-reports");
  const effectiveNow = nowMs ?? Date.now();
  const rows = await withUser(admin, (db) =>
    db.query<ScoreReportRow>(
      `${REPORT_SELECT_SQL}
       order by r.created_at desc
       limit 200`,
    ),
  );
  return rows.map((row) => mapSummary(row, effectiveNow));
}

export async function getAdminScoreReportDetail(
  reportId: string,
  nowMs?: number,
): Promise<AdminScoreReportDetail | null> {
  const admin = await requireAdmin("/admin/score-reports");
  const effectiveNow = nowMs ?? Date.now();
  if (!isUuid(reportId)) return null;

  const row = await withUser(admin, (db) =>
    db.one<ScoreReportRow>(
      `${REPORT_SELECT_SQL}
       where r.id = $1`,
      [reportId.trim()],
    ),
  );
  if (!row) return null;

  const summary = mapSummary(row, effectiveNow);

  let recordingUrl: string | null = null;
  if (summary.hasRecording && row.audio_path) {
    let ttlSeconds = SCORE_REPORT_SIGNED_URL_SECONDS;
    if (row.audio_expires_at !== null) {
      const expiresMs =
        row.audio_expires_at instanceof Date
          ? row.audio_expires_at.getTime()
          : Date.parse(row.audio_expires_at);
      if (Number.isFinite(expiresMs)) {
        ttlSeconds = Math.min(
          SCORE_REPORT_SIGNED_URL_SECONDS,
          Math.max(1, Math.floor((expiresMs - effectiveNow) / 1000)),
        );
      }
    }
    try {
      recordingUrl = createRecordingSignedUrl(
        row.attempt_user_id,
        row.audio_path,
        ttlSeconds,
        effectiveNow,
      );
    } catch {
      recordingUrl = null;
    }
  }

  const thresholds = await getActiveSpeechThresholds();
  const level = isCefrLevel(row.lesson_cefr) ? row.lesson_cefr : null;
  const { levelKey, threshold } = resolveThresholdsForLevel(thresholds, level);

  return {
    ...summary,
    hasRecording: recordingUrl !== null,
    recordingUrl,
    assessment: buildAssessmentFromRow(row),
    threshold,
    levelKey,
  };
}

export async function updateAdminScoreReport(
  reportId: string,
  input: { status: ScoreReportStatus; adminNote: string | null },
  nowMs?: number,
): Promise<AdminScoreReportDetail | null> {
  const admin = await requireAdmin("/admin/score-reports");
  const effectiveNow = nowMs ?? Date.now();
  if (!isUuid(reportId)) return null;

  const reviewedBy = input.status === "reviewed" ? admin.id : null;
  const reviewedAt =
    input.status === "reviewed" ? new Date(effectiveNow).toISOString() : null;

  const updated = await withUser(admin, (db) =>
    db.one<{ id: string }>(
      `update public.score_report
       set status = $2,
           admin_note = $3,
           reviewed_by = case when $2 = 'reviewed' then coalesce(reviewed_by, $4) else null end,
           reviewed_at = case when $2 = 'reviewed' then coalesce(reviewed_at, $5) else null end
       where id = $1
       returning id`,
      [reportId.trim(), input.status, input.adminNote, reviewedBy, reviewedAt],
    ),
  );
  if (!updated) return null;

  return getAdminScoreReportDetail(updated.id, effectiveNow);
}
