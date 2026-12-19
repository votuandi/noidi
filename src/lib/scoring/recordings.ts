import { createRecordingSignedUrl } from "../storage/recordings";
import type { SavedRecordingPair, SavedRecordingView, WordScore } from "./types";

export const DEFAULT_RECORDING_RETENTION_DAYS = 30;

export interface StoredAttemptRow {
  id: string;
  segment_id: string | null;
  overall: number | string | null;
  audio_path: string | null;
  audio_expires_at: string | Date | null;
  words: unknown;
  raw: unknown;
  created_at: string | Date;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toTimestampMs(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function normalizeWords(raw: unknown): WordScore[] {
  if (!Array.isArray(raw)) return [];
  const out: WordScore[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.word !== "string") continue;
    const errorType =
      obj.errorType === "mispronunciation" ||
      obj.errorType === "omission" ||
      obj.errorType === "insertion" ||
      obj.errorType === "none"
        ? obj.errorType
        : "none";
    const phonemes = Array.isArray(obj.phonemes)
      ? obj.phonemes
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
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

export function normalizeRetentionDays(value: unknown): number {
  const num = toFiniteNumber(value);
  if (num === null) return DEFAULT_RECORDING_RETENTION_DAYS;
  if (num <= 0) return 0;
  return Math.floor(num);
}

export function speechItemKey(segmentId: string, raw: unknown): string {
  const rawObj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  const chunkIndex = rawObj ? toFiniteNumber(rawObj.chunkIndex) : null;
  const chunkTotal = rawObj ? toFiniteNumber(rawObj.chunkTotal) : null;
  if (
    chunkIndex !== null &&
    chunkTotal !== null &&
    chunkTotal > 1 &&
    chunkIndex >= 0 &&
    chunkIndex < chunkTotal
  ) {
    return `${segmentId}-chunk-${chunkIndex}`;
  }
  return `${segmentId}-full`;
}

export function selectFirstAndBestRecordings<T extends StoredAttemptRow>(
  rows: readonly T[],
  nowMs = Date.now(),
): { first: T | null; best: T | null } {
  const valid = rows.filter((row) => {
    if (typeof row.audio_path !== "string" || row.audio_path.trim().length === 0) {
      return false;
    }
    if (toFiniteNumber(row.overall) === null) {
      return false;
    }
    if (row.audio_expires_at !== null && row.audio_expires_at !== undefined) {
      const expiresMs = toTimestampMs(row.audio_expires_at);
      if (expiresMs === null || expiresMs <= nowMs) {
        return false;
      }
    }
    return true;
  });

  if (valid.length === 0) {
    return { first: null, best: null };
  }

  let first = valid[0];
  let best = valid[0];

  for (let i = 1; i < valid.length; i += 1) {
    const candidate = valid[i];

    const firstMs = toTimestampMs(first.created_at) ?? Number.POSITIVE_INFINITY;
    const candMs = toTimestampMs(candidate.created_at) ?? Number.POSITIVE_INFINITY;
    if (candMs < firstMs || (candMs === firstMs && candidate.id.localeCompare(first.id) < 0)) {
      first = candidate;
    }

    const bestScore = toFiniteNumber(best.overall) ?? -1;
    const candScore = toFiniteNumber(candidate.overall) ?? -1;
    const bestMs = toTimestampMs(best.created_at) ?? Number.NEGATIVE_INFINITY;
    if (
      candScore > bestScore ||
      (candScore === bestScore &&
        (candMs > bestMs || (candMs === bestMs && candidate.id.localeCompare(best.id) > 0)))
    ) {
      best = candidate;
    }
  }

  return { first, best };
}

export function decideRecordingStorage(
  existing: { first: StoredAttemptRow | null; best: StoredAttemptRow | null },
  newOverall: number,
  retentionDays: number,
): { shouldStore: boolean; pruneAttemptId: string | null; pruneAudioPath: string | null } {
  if (retentionDays <= 0) {
    return { shouldStore: false, pruneAttemptId: null, pruneAudioPath: null };
  }

  if (!existing.first) {
    return { shouldStore: true, pruneAttemptId: null, pruneAudioPath: null };
  }

  const bestRow = existing.best ?? existing.first;
  const bestScore = toFiniteNumber(bestRow.overall) ?? -1;

  if (newOverall >= bestScore) {
    if (bestRow.id !== existing.first.id && bestRow.audio_path) {
      return {
        shouldStore: true,
        pruneAttemptId: bestRow.id,
        pruneAudioPath: bestRow.audio_path,
      };
    }
    return { shouldStore: true, pruneAttemptId: null, pruneAudioPath: null };
  }

  return { shouldStore: false, pruneAttemptId: null, pruneAudioPath: null };
}

function toSavedRecordingView(userId: string, row: StoredAttemptRow | null): SavedRecordingView | null {
  if (!row || !row.audio_path) return null;
  const overall = toFiniteNumber(row.overall);
  if (overall === null) return null;
  try {
    const audioUrl = createRecordingSignedUrl(userId, row.audio_path);
    return {
      attemptId: row.id,
      overall,
      audioUrl,
      createdAt: toIsoString(row.created_at),
      words: normalizeWords(row.words),
    };
  } catch {
    return null;
  }
}

export function toSavedRecordingPair(
  userId: string,
  pair: { first: StoredAttemptRow | null; best: StoredAttemptRow | null },
): SavedRecordingPair {
  const first = toSavedRecordingView(userId, pair.first);
  const best =
    pair.best && pair.first && pair.best.id === pair.first.id
      ? first
      : toSavedRecordingView(userId, pair.best);
  return { first, best };
}

export function groupSavedRecordingsByItemKey(
  userId: string,
  rows: readonly StoredAttemptRow[],
  nowMs = Date.now(),
): Record<string, SavedRecordingPair> {
  const grouped = new Map<string, StoredAttemptRow[]>();
  for (const row of rows) {
    if (!row.segment_id) continue;
    const key = speechItemKey(row.segment_id, row.raw);
    const list = grouped.get(key);
    if (list) {
      list.push(row);
    } else {
      grouped.set(key, [row]);
    }
  }

  const result: Record<string, SavedRecordingPair> = {};
  for (const [key, groupRows] of grouped.entries()) {
    const pair = toSavedRecordingPair(userId, selectFirstAndBestRecordings(groupRows, nowMs));
    if (pair.first || pair.best) {
      result[key] = pair;
    }
  }
  return result;
}
