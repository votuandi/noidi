import type { DictationErrorKind, StoredDictationAnswers } from "./dictation";
import type { StoredGapAnswers } from "./gaps";
import { isValidLessonSlug, type StoredMcqAnswers } from "./mcq";

export const LISTENING_WEIGHTS = {
  mcq: 0.25,
  gap: 0.25,
  dictation: 0.3,
  summary: 0.2,
} as const;

export const LISTENING_ERROR_GROUPS = [
  "final-sound",
  "weak-form",
  "linking",
  "number-name",
  "word-miss",
] as const;

export type ListeningErrorGroup = (typeof LISTENING_ERROR_GROUPS)[number];
export type ListeningPartKey = "mcq" | "gap" | "dictation" | "summary";
export type MissedSourceKey = "mcq" | "gap" | "dictation";
export type ListeningPartScores = Record<ListeningPartKey, number | null>;
export type ListeningErrorStats = Record<ListeningErrorGroup, number>;

export type MissedSentenceDetail = {
  segmentId: string;
  sources: MissedSourceKey[];
  errorCount: number;
  groups: ListeningErrorGroup[];
};

export type MissedSentenceView = MissedSentenceDetail & {
  speaker: string;
  text: string;
  vi: string | null;
  startMs: number;
  endMs: number;
};

export type ErrorGroupComparison = {
  group: ListeningErrorGroup;
  current: number;
  recentAvg: number | null;
  delta: number | null;
  trend: "better" | "worse" | "same" | "none";
};

export type ListeningResultSnapshot = {
  id: string;
  attemptNo: number;
  createdAt: string;
  scores: ListeningPartScores;
  overallScore: number;
  errorStats: ListeningErrorStats;
  missedSegmentIds: string[];
  missedDetails: MissedSentenceDetail[];
};

export type ListeningResultPayload = {
  latest: ListeningResultSnapshot | null;
  first: ListeningResultSnapshot | null;
  best: ListeningResultSnapshot | null;
  totalAttempts: number;
  recentLessonCount: number;
  recentComparison: ErrorGroupComparison[];
  missedSentences: MissedSentenceView[];
  pendingParts: ListeningPartKey[];
};

export type ListeningResultSegmentRef = {
  id: string;
  speakerLabel: string;
  text: string;
  vi?: string | null;
  startMs: number;
  endMs: number;
};

const ALLOWED_BODY_KEYS = new Set(["slug", "version"]);
const PART_KEYS: readonly ListeningPartKey[] = ["mcq", "gap", "dictation", "summary"];
const SOURCE_ORDER: readonly MissedSourceKey[] = ["mcq", "gap", "dictation"];
const ERROR_GROUP_SET = new Set<string>(LISTENING_ERROR_GROUPS);
const SOURCE_SET = new Set<string>(SOURCE_ORDER);
const MAX_RECENT_LESSONS = 5;
const TREND_THRESHOLD = 0.3;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function emptyErrorStats(): ListeningErrorStats {
  return {
    "final-sound": 0,
    "weak-form": 0,
    linking: 0,
    "number-name": 0,
    "word-miss": 0,
  };
}

export function emptyListeningResultPayload(
  pendingParts: ListeningPartKey[] = [],
): ListeningResultPayload {
  return {
    latest: null,
    first: null,
    best: null,
    totalAttempts: 0,
    recentLessonCount: 0,
    recentComparison: [],
    missedSentences: [],
    pendingParts,
  };
}

export function normalizeErrorStats(raw: unknown): ListeningErrorStats {
  const stats = emptyErrorStats();
  if (!isPlainObject(raw)) return stats;
  for (const group of LISTENING_ERROR_GROUPS) {
    const val = raw[group];
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      stats[group] = Math.floor(val);
    }
  }
  return stats;
}

export function normalizeMissedDetails(raw: unknown): MissedSentenceDetail[] {
  if (!Array.isArray(raw)) return [];
  const result: MissedSentenceDetail[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    if (typeof item.segmentId !== "string" || item.segmentId.trim().length === 0) continue;
    const rawSources = Array.isArray(item.sources) ? item.sources : [];
    const sources = SOURCE_ORDER.filter(
      (s) => SOURCE_SET.has(s) && rawSources.some((r) => r === s),
    );
    const rawGroups = Array.isArray(item.groups) ? item.groups : [];
    const groups = LISTENING_ERROR_GROUPS.filter(
      (g) => ERROR_GROUP_SET.has(g) && rawGroups.some((r) => r === g),
    );
    const errorCount =
      typeof item.errorCount === "number" && Number.isFinite(item.errorCount) && item.errorCount >= 0
        ? Math.floor(item.errorCount)
        : 0;
    result.push({
      segmentId: item.segmentId,
      sources,
      errorCount,
      groups,
    });
  }
  return result.slice(0, 5);
}

export function parseListeningResultBody(text: string): { slug: string; version: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }

  if (!isPlainObject(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length !== ALLOWED_BODY_KEYS.size || keys.some((k) => !ALLOWED_BODY_KEYS.has(k))) {
    return null;
  }

  if (!isValidLessonSlug(raw.slug)) return null;
  if (typeof raw.version !== "number" || !Number.isSafeInteger(raw.version) || raw.version < 1) {
    return null;
  }

  return { slug: raw.slug, version: raw.version };
}

export function computeWeightedListeningScore(scores: ListeningPartScores): number | null {
  let weightedSum = 0;
  let weightTotal = 0;

  for (const part of PART_KEYS) {
    const score = scores[part];
    if (score === null || !Number.isFinite(score)) continue;
    const clamped = Math.max(0, Math.min(100, score));
    const weight = LISTENING_WEIGHTS[part];
    weightedSum += clamped * weight;
    weightTotal += weight;
  }

  if (weightTotal <= 0) return null;
  return round2(weightedSum / weightTotal);
}

function dictationErrorGroup(kind: DictationErrorKind): ListeningErrorGroup {
  switch (kind) {
    case "missing-final-sound":
      return "final-sound";
    case "missing-function-word":
      return "weak-form";
    case "missing-word":
    case "wrong-word":
    case "extra-word":
      return "word-miss";
  }
}

export function aggregateListeningErrors(input: {
  gap?: StoredGapAnswers | null;
  dictation?: StoredDictationAnswers | null;
}): ListeningErrorStats {
  const stats = emptyErrorStats();

  if (input.gap && Array.isArray(input.gap.items)) {
    for (const item of input.gap.items) {
      if (item.status !== "wrong") continue;
      if (ERROR_GROUP_SET.has(item.group)) {
        stats[item.group] += 1;
      }
    }
  }

  if (input.dictation && Array.isArray(input.dictation.items)) {
    for (const item of input.dictation.items) {
      if (!Array.isArray(item.errors)) continue;
      for (const err of item.errors) {
        const group = dictationErrorGroup(err.kind);
        stats[group] += 1;
      }
    }
  }

  return stats;
}

export function compareWithRecentLessons(
  current: ListeningErrorStats,
  recentLessons: readonly ListeningErrorStats[],
): { recentLessonCount: number; items: ErrorGroupComparison[] } {
  const capped = recentLessons.slice(0, MAX_RECENT_LESSONS);
  const recentLessonCount = capped.length;

  const items: ErrorGroupComparison[] = LISTENING_ERROR_GROUPS.map((group) => {
    const cur = current[group] ?? 0;
    if (recentLessonCount === 0) {
      return {
        group,
        current: cur,
        recentAvg: null,
        delta: null,
        trend: "none",
      };
    }

    const total = capped.reduce((sum, lessonStats) => sum + (lessonStats[group] ?? 0), 0);
    const avg = round1(total / recentLessonCount);
    const delta = round1(cur - avg);

    let trend: ErrorGroupComparison["trend"] = "same";
    if (delta <= -TREND_THRESHOLD) {
      trend = "better";
    } else if (delta >= TREND_THRESHOLD) {
      trend = "worse";
    }

    return {
      group,
      current: cur,
      recentAvg: avg,
      delta,
      trend,
    };
  });

  return { recentLessonCount, items };
}

export function extractMissedSentences(input: {
  mcq?: StoredMcqAnswers | null;
  gap?: StoredGapAnswers | null;
  dictation?: StoredDictationAnswers | null;
  validSegmentIds: readonly string[];
  limit?: number;
}): MissedSentenceDetail[] {
  const limit = Math.max(0, input.limit ?? 5);
  if (limit === 0 || input.validSegmentIds.length === 0) return [];

  const orderById = new Map<string, number>();
  for (let i = 0; i < input.validSegmentIds.length; i += 1) {
    const id = input.validSegmentIds[i];
    if (!orderById.has(id)) {
      orderById.set(id, i);
    }
  }

  type Bucket = {
    segmentId: string;
    order: number;
    rankScore: number;
    errorCount: number;
    sources: Set<MissedSourceKey>;
    groups: Set<ListeningErrorGroup>;
  };

  const buckets = new Map<string, Bucket>();

  const ensureBucket = (segmentId: string): Bucket | null => {
    const order = orderById.get(segmentId);
    if (order === undefined) return null;
    let bucket = buckets.get(segmentId);
    if (!bucket) {
      bucket = {
        segmentId,
        order,
        rankScore: 0,
        errorCount: 0,
        sources: new Set<MissedSourceKey>(),
        groups: new Set<ListeningErrorGroup>(),
      };
      buckets.set(segmentId, bucket);
    }
    return bucket;
  };

  if (input.mcq && Array.isArray(input.mcq.items)) {
    for (const item of input.mcq.items) {
      if (item.correct) continue;
      const bucket = ensureBucket(item.segmentId);
      if (!bucket) continue;
      bucket.rankScore += 1.5;
      bucket.errorCount += 1;
      bucket.sources.add("mcq");
    }
  }

  if (input.gap && Array.isArray(input.gap.items)) {
    for (const item of input.gap.items) {
      if (item.status !== "wrong") continue;
      const bucket = ensureBucket(item.segmentId);
      if (!bucket) continue;
      bucket.rankScore += 2;
      bucket.errorCount += 1;
      bucket.sources.add("gap");
      if (ERROR_GROUP_SET.has(item.group)) {
        bucket.groups.add(item.group);
      }
    }
  }

  if (input.dictation && Array.isArray(input.dictation.items)) {
    for (const item of input.dictation.items) {
      if (!Array.isArray(item.errors) || item.errors.length === 0) continue;
      const bucket = ensureBucket(item.segmentId);
      if (!bucket) continue;
      for (const err of item.errors) {
        bucket.rankScore += 2;
        bucket.errorCount += 1;
        bucket.sources.add("dictation");
        bucket.groups.add(dictationErrorGroup(err.kind));
      }
    }
  }

  const ranked = Array.from(buckets.values())
    .filter((b) => b.rankScore > 0)
    .sort((a, b) => (b.rankScore !== a.rankScore ? b.rankScore - a.rankScore : a.order - b.order))
    .slice(0, limit);

  return ranked.map((b) => ({
    segmentId: b.segmentId,
    sources: SOURCE_ORDER.filter((s) => b.sources.has(s)),
    errorCount: b.errorCount,
    groups: LISTENING_ERROR_GROUPS.filter((g) => b.groups.has(g)),
  }));
}

export function hydrateMissedSentences(
  details: readonly MissedSentenceDetail[],
  segments: readonly ListeningResultSegmentRef[],
): MissedSentenceView[] {
  const byId = new Map<string, ListeningResultSegmentRef>();
  for (const seg of segments) {
    byId.set(seg.id, seg);
  }

  const views: MissedSentenceView[] = [];
  for (const detail of details) {
    const seg = byId.get(detail.segmentId);
    if (!seg) continue;
    views.push({
      ...detail,
      speaker: seg.speakerLabel,
      text: seg.text,
      vi: seg.vi?.trim() || null,
      startMs: seg.startMs,
      endMs: seg.endMs,
    });
  }
  return views;
}

export function summarizeAttemptHistory(rows: readonly ListeningResultSnapshot[]): {
  latest: ListeningResultSnapshot | null;
  first: ListeningResultSnapshot | null;
  best: ListeningResultSnapshot | null;
  totalAttempts: number;
} {
  if (rows.length === 0) {
    return { latest: null, first: null, best: null, totalAttempts: 0 };
  }

  let first = rows[0];
  let latest = rows[0];
  let best = rows[0];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.attemptNo < first.attemptNo) {
      first = row;
    }
    if (row.attemptNo > latest.attemptNo) {
      latest = row;
    }
    if (
      row.overallScore > best.overallScore ||
      (row.overallScore === best.overallScore && row.attemptNo > best.attemptNo)
    ) {
      best = row;
    }
  }

  return {
    latest,
    first,
    best,
    totalAttempts: rows.length,
  };
}
