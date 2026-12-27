import {
  CEFR_LEVELS,
  DEFAULT_LEVEL,
  GOAL_TOPIC_GROUPS,
  parseCefrLevel,
  parseLearningGoal,
  type CefrLevel,
} from "../placement/config";

export type TodayLessonItem = {
  id: string;
  slug: string;
  title: string;
  situation: string | null;
  topic: string;
  cefr: CefrLevel;
  accent: string;
  durationMs: number;
  wpm: number;
  createdAt: string;
};

export type TodayProgressRow = {
  lessonId: string;
  step: string;
  listenPasses: number;
  completedAt: string | null;
  updatedAt: string;
};

export type LessonAction = "continue" | "start" | "review";

export type PrimaryRecommendation = {
  lesson: TodayLessonItem;
  action: LessonAction;
  reason: "in_progress" | "matched" | "fallback" | "all_completed";
};

export type AlternativeRecommendation = {
  lesson: TodayLessonItem;
  action: LessonAction;
};

export type TodayRecommendation = {
  primary: PrimaryRecommendation | null;
  alternatives: AlternativeRecommendation[];
  targetLevel: CefrLevel;
  lastAccent: string | null;
};

function cefrDistance(cefr: string, target: CefrLevel): number {
  const a = CEFR_LEVELS.indexOf(cefr as CefrLevel);
  const b = CEFR_LEVELS.indexOf(target);
  if (a === -1 || b === -1) return 99;
  return Math.abs(a - b);
}

function compareIsoDesc(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) {
    return tb - ta;
  }
  return b.localeCompare(a);
}

function compareIsoAsc(a: string, b: string): number {
  return compareIsoDesc(b, a);
}

export function pickTodayLessons(input: {
  lessons: readonly TodayLessonItem[];
  progress: readonly TodayProgressRow[];
  listenLevel: string | null;
  goal: string | null;
}): TodayRecommendation {
  const targetLevel = parseCefrLevel(input.listenLevel) ?? DEFAULT_LEVEL;
  const parsedGoal = parseLearningGoal(input.goal);
  const preferredTopics = parsedGoal ? GOAL_TOPIC_GROUPS[parsedGoal] : [];

  const lessonById = new Map<string, TodayLessonItem>();
  for (const lesson of input.lessons) {
    lessonById.set(lesson.id, lesson);
  }

  const validProgress = [...input.progress]
    .filter((row) => lessonById.has(row.lessonId))
    .sort((a, b) => compareIsoDesc(a.updatedAt, b.updatedAt));

  const lastAccent =
    validProgress.length > 0
      ? (lessonById.get(validProgress[0].lessonId)?.accent ?? null)
      : null;

  if (input.lessons.length === 0) {
    return {
      primary: null,
      alternatives: [],
      targetLevel,
      lastAccent,
    };
  }

  const inProgressLessonIds = new Set<string>();
  const completedAtByLessonId = new Map<string, string>();
  for (const row of validProgress) {
    if (row.completedAt === null) {
      inProgressLessonIds.add(row.lessonId);
    } else if (!completedAtByLessonId.has(row.lessonId)) {
      completedAtByLessonId.set(row.lessonId, row.completedAt);
    }
  }

  let primary: PrimaryRecommendation | null = null;

  const latestInProgress = validProgress.find((row) => row.completedAt === null);
  if (latestInProgress) {
    const lesson = lessonById.get(latestInProgress.lessonId)!;
    primary = {
      lesson,
      action: "continue",
      reason: "in_progress",
    };
  } else {
    const unlearned = input.lessons.filter(
      (lesson) => !completedAtByLessonId.has(lesson.id),
    );

    if (unlearned.length > 0) {
      const sortedUnlearned = [...unlearned].sort((a, b) => {
        const distDiff =
          cefrDistance(a.cefr, targetLevel) - cefrDistance(b.cefr, targetLevel);
        if (distDiff !== 0) return distDiff;

        if (preferredTopics.length > 0) {
          const aTopic = preferredTopics.includes(a.topic) ? 0 : 1;
          const bTopic = preferredTopics.includes(b.topic) ? 0 : 1;
          if (aTopic !== bTopic) return aTopic - bTopic;
        }

        if (lastAccent !== null) {
          const aAccent = a.accent !== lastAccent ? 0 : 1;
          const bAccent = b.accent !== lastAccent ? 0 : 1;
          if (aAccent !== bAccent) return aAccent - bAccent;
        }

        const createdDiff = compareIsoDesc(a.createdAt, b.createdAt);
        if (createdDiff !== 0) return createdDiff;

        return a.slug.localeCompare(b.slug);
      });

      const chosen = sortedUnlearned[0];
      primary = {
        lesson: chosen,
        action: "start",
        reason: chosen.cefr === targetLevel ? "matched" : "fallback",
      };
    } else {
      const sortedCompleted = [...input.lessons].sort((a, b) => {
        const aCompleted = completedAtByLessonId.get(a.id) ?? "";
        const bCompleted = completedAtByLessonId.get(b.id) ?? "";
        const completedDiff = compareIsoAsc(aCompleted, bCompleted);
        if (completedDiff !== 0) return completedDiff;
        return a.slug.localeCompare(b.slug);
      });

      primary = {
        lesson: sortedCompleted[0],
        action: "review",
        reason: "all_completed",
      };
    }
  }

  const primaryId = primary.lesson.id;
  const primaryAccent = primary.lesson.accent;

  const remainingSameLevel = input.lessons.filter(
    (lesson) => lesson.id !== primaryId && lesson.cefr === targetLevel,
  );
  const sortedAlternatives = [...remainingSameLevel].sort((a, b) => {
    const aCompleted = completedAtByLessonId.has(a.id) ? 1 : 0;
    const bCompleted = completedAtByLessonId.has(b.id) ? 1 : 0;
    if (aCompleted !== bCompleted) return aCompleted - bCompleted;

    if (preferredTopics.length > 0) {
      const aTopic = preferredTopics.includes(a.topic) ? 0 : 1;
      const bTopic = preferredTopics.includes(b.topic) ? 0 : 1;
      if (aTopic !== bTopic) return aTopic - bTopic;
    }

    const accentRank = (accent: string): number => {
      const diffPrimary = accent !== primaryAccent;
      const diffLast = lastAccent === null || accent !== lastAccent;
      if (diffPrimary && diffLast) return 0;
      if (diffPrimary) return 1;
      if (diffLast) return 2;
      return 3;
    };
    const accentDiff = accentRank(a.accent) - accentRank(b.accent);
    if (accentDiff !== 0) return accentDiff;

    const createdDiff = compareIsoDesc(a.createdAt, b.createdAt);
    if (createdDiff !== 0) return createdDiff;

    return a.slug.localeCompare(b.slug);
  });

  const alternatives: AlternativeRecommendation[] = sortedAlternatives
    .slice(0, 2)
    .map((lesson) => ({
      lesson,
      action: inProgressLessonIds.has(lesson.id)
        ? "continue"
        : completedAtByLessonId.has(lesson.id)
          ? "review"
          : "start",
    }));

  return {
    primary,
    alternatives,
    targetLevel,
    lastAccent,
  };
}
