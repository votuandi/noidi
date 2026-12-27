export type SpeechAttemptRow = {
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  segmentId: string;
  text: string;
  vi: string | null;
  overall: number;
  createdAt: string;
};

export type LowestSentenceItem = {
  lessonSlug: string;
  lessonTitle: string;
  segmentId: string;
  text: string;
  vi: string | null;
  score: number;
  createdAt: string;
};

function compareIsoDesc(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) {
    return tb - ta;
  }
  return b.localeCompare(a);
}

export function pickLowestSentencesThisWeek(
  rows: readonly SpeechAttemptRow[],
  limit = 5,
): LowestSentenceItem[] {
  if (limit <= 0 || rows.length === 0) return [];

  const latestByKey = new Map<string, SpeechAttemptRow>();
  for (const row of rows) {
    if (!Number.isFinite(row.overall)) continue;
    const key = `${row.lessonId}::${row.segmentId}`;
    const existing = latestByKey.get(key);
    if (!existing || compareIsoDesc(row.createdAt, existing.createdAt) < 0) {
      latestByKey.set(key, row);
    }
  }

  return [...latestByKey.values()]
    .map((row) => ({
      lessonSlug: row.lessonSlug,
      lessonTitle: row.lessonTitle,
      segmentId: row.segmentId,
      text: row.text,
      vi: row.vi,
      score: Math.round(row.overall),
      createdAt: row.createdAt,
    }))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const createdDiff = compareIsoDesc(a.createdAt, b.createdAt);
      if (createdDiff !== 0) return createdDiff;
      return a.segmentId.localeCompare(b.segmentId);
    })
    .slice(0, limit);
}
