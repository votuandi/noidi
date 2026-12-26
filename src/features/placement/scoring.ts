import { gradeDictation, type DictationSegment } from "../tests/dictation";
import {
  CEFR_LEVELS,
  GOAL_TOPIC_GROUPS,
  PLACEMENT_BANDS,
  type CefrLevel,
  type LearningGoal,
  type PlacementBand,
} from "./config";

export type PlacementClipGrade = {
  score: number;
  dictationScore: number;
  questionCorrect: boolean;
  passed: boolean;
};

export type PlacementListeningEntry = {
  band: PlacementBand;
  score: number;
  dictationScore: number;
  questionCorrect: boolean;
  passed: boolean;
};

export type PlacementSpeakingEntry = {
  sentenceIndex: number;
  score: number;
  accuracy: number;
  fluency: number;
};

export type RecommendedLessonCandidate = {
  slug: string;
  title: string;
  topic: string;
  cefr: string;
  durationMs: number;
  status?: string;
};

export type RecommendedLesson = {
  slug: string;
  title: string;
  topic: string;
  cefr: string;
  durationMs: number;
};

export function gradePlacementClip(
  segment: DictationSegment,
  expectedAnswerIndex: number,
  dictation: string,
  selectedIndex: number,
): PlacementClipGrade {
  const itemId = `placement-${segment.id}`;
  const graded = gradeDictation(
    [{ id: itemId, segmentId: segment.id }],
    [segment],
    { [itemId]: dictation },
  );
  const dictationScore = graded.results[0]?.score ?? 0;
  const questionCorrect = Number.isInteger(selectedIndex) && selectedIndex === expectedAnswerIndex;
  const score = Math.round(dictationScore * 0.6 + (questionCorrect ? 100 : 0) * 0.4);
  const passed = score >= 65 && dictationScore >= 50;

  return {
    score,
    dictationScore,
    questionCorrect,
    passed,
  };
}

export function shouldStopEarly(results: readonly Pick<PlacementListeningEntry, "passed">[]): boolean {
  if (results.length < 2) return false;
  const last = results[results.length - 1];
  const prev = results[results.length - 2];
  return prev.passed === false && last.passed === false;
}

export function bandToCefrLevel(band: PlacementBand | null): CefrLevel {
  if (!band || band === "A2" || band === "A2+") return "A2";
  if (band === "B1" || band === "B1+") return "B1";
  return "B2";
}

export function computeListenLevel(
  results: readonly Pick<PlacementListeningEntry, "band" | "passed">[],
): { highestBand: PlacementBand | null; listenLevel: CefrLevel } {
  let highestIndex = -1;
  for (const item of results) {
    if (!item.passed) continue;
    const idx = PLACEMENT_BANDS.indexOf(item.band);
    if (idx > highestIndex) {
      highestIndex = idx;
    }
  }
  const highestBand = highestIndex >= 0 ? PLACEMENT_BANDS[highestIndex] : null;
  return {
    highestBand,
    listenLevel: bandToCefrLevel(highestBand),
  };
}

export function computeSpeakLevel(
  scores: readonly number[],
  fallbackLevel: CefrLevel,
): CefrLevel {
  const valid = scores.filter((n) => typeof n === "number" && Number.isFinite(n));
  if (valid.length === 0) return fallbackLevel;
  const avg = valid.reduce((sum, n) => sum + n, 0) / valid.length;
  if (avg < 60) return "A2";
  if (avg < 80) return "B1";
  return "B2";
}

function cefrDistance(cefr: string, target: CefrLevel): number {
  const a = CEFR_LEVELS.indexOf(cefr as CefrLevel);
  const b = CEFR_LEVELS.indexOf(target);
  if (a === -1 || b === -1) return 99;
  return Math.abs(a - b);
}

export function pickRecommendedLesson(
  lessons: readonly RecommendedLessonCandidate[],
  listenLevel: CefrLevel,
  goal: LearningGoal | null,
): RecommendedLesson | null {
  const published = lessons.filter((l) => l.status === undefined || l.status === "published");
  if (published.length === 0) return null;

  const preferredTopics = goal ? GOAL_TOPIC_GROUPS[goal] : [];

  const exactCefrAndGoal = published.find(
    (l) => l.cefr === listenLevel && preferredTopics.includes(l.topic),
  );
  if (exactCefrAndGoal) return toRecommendedLesson(exactCefrAndGoal);

  const exactCefr = published.find((l) => l.cefr === listenLevel);
  if (exactCefr) return toRecommendedLesson(exactCefr);

  const sorted = [...published].sort((a, b) => {
    const distDiff = cefrDistance(a.cefr, listenLevel) - cefrDistance(b.cefr, listenLevel);
    if (distDiff !== 0) return distDiff;
    const aGoal = preferredTopics.includes(a.topic) ? 0 : 1;
    const bGoal = preferredTopics.includes(b.topic) ? 0 : 1;
    return aGoal - bGoal;
  });

  return toRecommendedLesson(sorted[0]);
}

function toRecommendedLesson(lesson: RecommendedLessonCandidate): RecommendedLesson {
  return {
    slug: lesson.slug,
    title: lesson.title,
    topic: lesson.topic,
    cefr: lesson.cefr,
    durationMs: lesson.durationMs,
  };
}
