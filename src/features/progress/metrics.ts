import {
  LISTENING_ERROR_GROUPS,
  normalizeErrorStats,
  type ListeningErrorGroup,
  type ListeningErrorStats,
} from "../tests/results";
import { normalizePhonemeToIpa } from "../../lib/scoring/phonemes";

export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

function getLocalDateString(tz: string, now: Date = new Date()): string {
  const candidate = tz?.trim() || DEFAULT_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: candidate,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback Asia/Ho_Chi_Minh khi múi giờ không hợp lệ.
  }

  const fallback = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = fallback.find((p) => p.type === "year")?.value ?? "1970";
  const month = fallback.find((p) => p.type === "month")?.value ?? "01";
  const day = fallback.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export const WEAK_PHONEME_MIN_ATTEMPTS = 10;
export const WEEKLY_CHART_WEEKS = 8;
export const PHONEME_TREND_WEEKS = 4;
export const DEFAULT_DAILY_GOAL_MINUTES = 15;

export type ProgressOverview = {
  todayMinutes?: number;
  todayGoalMet?: boolean;
  restDayUsedThisWeek?: boolean;
  minutesThisWeek: number;
  dailyGoalMinutes: number;
  weeklyGoalMinutes: number;
  lessonsDoneThisWeek: number;
  lessonsDoneTotal: number;
  sentencesShadowedThisWeek: number;
  streakDays: number;
};

export type WeeklyMetricPoint = {
  weekStart: string;
  label: string;
  minutes: number;
  listeningAvg: number | null;
  pronunciationAvg: number | null;
  errorGroupRates: Record<ListeningErrorGroup, number | null>;
};

export type PhonemeWeeklyPoint = {
  weekStart: string;
  label: string;
  avgScore: number | null;
  attempts: number;
};

export type WeakPhonemeSummary = {
  phoneme: string;
  attempts: number;
  avgScore: number;
  weeklyTrend: PhonemeWeeklyPoint[];
  delta4w: number | null;
};

export type TopListeningErrorSummary = {
  group: ListeningErrorGroup;
  totalErrors: number;
  accuracyRate: number | null;
  delta4w: number | null;
};

export type ProgressSummary = {
  timezone: string;
  overview: ProgressOverview;
  weeks: WeeklyMetricPoint[];
  weakPhonemes: WeakPhonemeSummary[];
  trackedPhonemesCount: number;
  nearThresholdPhoneme: { phoneme: string; attempts: number } | null;
  topListeningErrors: TopListeningErrorSummary[];
  hasAnyActivity: boolean;
};

export type ProgressDailyActivityRow = {
  date: string;
  minutes: number;
  sentences_shadowed: number;
  lessons_done: number;
  commute_minutes?: number;
};

export type ProgressListeningResultRow = {
  lesson_id?: string;
  overall_score: number | string;
  error_stats: unknown;
  created_at: string;
};

export type ProgressTestAttemptRow = {
  type: string;
  answers: unknown;
  created_at: string;
};

export type ProgressSpeechAttemptRow = {
  overall: number | string | null;
  words: unknown;
  created_at: string;
};

export type ProgressPhonemeStatRow = {
  phoneme: string;
  attempts: number | string;
  avg_score: number | string;
};

export type ProgressRawInput = {
  timezone?: string | null;
  dailyGoalMinutes?: number | null;
  lessonsDoneTotal: number;
  dailyActivities: readonly ProgressDailyActivityRow[];
  listeningResults: readonly ProgressListeningResultRow[];
  testAttempts: readonly ProgressTestAttemptRow[];
  speechAttempts: readonly ProgressSpeechAttemptRow[];
  phonemeStats: readonly ProgressPhonemeStatRow[];
  now?: Date;
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ERROR_GROUP_SET = new Set<string>(LISTENING_ERROR_GROUPS);
const DICTATION_GROUPS: readonly ListeningErrorGroup[] = [
  "final-sound",
  "weak-form",
  "word-miss",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseUtcDate(localDate: string): Date | null {
  const match = DATE_RE.exec(localDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(localDate: string, deltaDays: number): string {
  const parsed = parseUtcDate(localDate);
  if (!parsed) return localDate;
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return formatUtcDate(parsed);
}

function formatWeekLabel(weekStart: string): string {
  const match = DATE_RE.exec(weekStart);
  if (!match) return weekStart;
  return `${match[3]}/${match[2]}`;
}

function toLocalDateFromTimestamp(
  timestamp: string,
  timezone: string,
): string | null {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalDateString(timezone, parsed);
}

function dictationKindToGroup(kind: unknown): ListeningErrorGroup | null {
  switch (kind) {
    case "missing-final-sound":
      return "final-sound";
    case "missing-function-word":
      return "weak-form";
    case "missing-word":
    case "wrong-word":
    case "extra-word":
      return "word-miss";
    default:
      return null;
  }
}

export function getMondayDateString(localDate: string): string {
  const parsed = parseUtcDate(localDate);
  if (!parsed) return localDate;
  const dayOfWeek = parsed.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = (dayOfWeek + 6) % 7;
  parsed.setUTCDate(parsed.getUTCDate() - diffToMonday);
  return formatUtcDate(parsed);
}

export function computeStreakDays(
  activeDates: Iterable<string>,
  todayLocalDate: string,
): number {
  return computeStreakStatus(activeDates, todayLocalDate).streakDays;
}

export function computeStreakStatus(
  activeDates: Iterable<string>,
  todayLocalDate: string,
) {
  const dates = new Set(
    Array.from(activeDates, (d) => d.trim()).filter(parseUtcDate),
  );
  if (!parseUtcDate(todayLocalDate) || !dates.size)
    return { streakDays: 0, restDayUsedThisWeek: false };
  const missedWeeks = new Set<string>();
  let streakDays = Number(dates.has(todayLocalDate));
  let cursor = todayLocalDate;
  for (let i = 0; i < 400; i++) {
    cursor = addDays(cursor, -1);
    if (dates.has(cursor)) {
      streakDays++;
      continue;
    }
    const week = getMondayDateString(cursor);
    if (missedWeeks.has(week)) break;
    missedWeeks.add(week);
  }
  return {
    streakDays,
    restDayUsedThisWeek:
      streakDays > 0 && missedWeeks.has(getMondayDateString(todayLocalDate)),
  };
}

function extractSpeechPhonemeScores(
  words: unknown,
): Array<{ phoneme: string; score: number }> {
  if (!Array.isArray(words)) return [];
  const entries: Array<{ phoneme: string; score: number }> = [];

  for (const word of words) {
    if (!isPlainObject(word) || !Array.isArray(word.phonemes)) continue;
    for (const item of word.phonemes) {
      if (!isPlainObject(item) || typeof item.phoneme !== "string") continue;
      const ipa = normalizePhonemeToIpa(item.phoneme);
      const score = toFiniteNumber(item.score);
      if (!ipa || score === null) continue;
      entries.push({ phoneme: ipa, score: Math.max(0, Math.min(100, score)) });
    }
  }

  return entries;
}

export function computeProgressSummary(input: ProgressRawInput): ProgressSummary {
  const timezone = input.timezone?.trim() || DEFAULT_TIMEZONE;
  const now = input.now ?? new Date();
  const todayLocalDate = getLocalDateString(timezone, now);
  const currentWeekStart = getMondayDateString(todayLocalDate);

  const weekStarts: string[] = [];
  for (let i = WEEKLY_CHART_WEEKS - 1; i >= 0; i -= 1) {
    weekStarts.push(addDays(currentWeekStart, -7 * i));
  }
  const weekIndexByStart = new Map<string, number>();
  weekStarts.forEach((ws, idx) => weekIndexByStart.set(ws, idx));

  const recent4WeekStarts = weekStarts.slice(-PHONEME_TREND_WEEKS);
  const recent4WeekSet = new Set(recent4WeekStarts);

  // 1. Daily activity aggregation + streak
  const minutesByWeek = new Array<number>(WEEKLY_CHART_WEEKS).fill(0);
  const dailyGoalMinutes =
    typeof input.dailyGoalMinutes === "number" &&
    Number.isFinite(input.dailyGoalMinutes) &&
    input.dailyGoalMinutes > 0
      ? Math.round(input.dailyGoalMinutes)
      : DEFAULT_DAILY_GOAL_MINUTES;

  let todayMinutes = 0;
  const activeDates: string[] = [];
  let minutesThisWeek = 0;
  let lessonsDoneThisWeek = 0;
  let sentencesShadowedThisWeek = 0;

  for (const row of input.dailyActivities) {
    const dateStr = row.date?.trim();
    if (!dateStr || !parseUtcDate(dateStr)) continue;
    const minutes = Math.max(0, Math.round(toFiniteNumber(row.minutes) ?? 0));
    const shadowed = Math.max(
      0,
      Math.round(toFiniteNumber(row.sentences_shadowed) ?? 0),
    );
    const lessonsDone = Math.max(
      0,
      Math.round(toFiniteNumber(row.lessons_done) ?? 0),
    );
    if (dateStr === todayLocalDate) todayMinutes = minutes;
    if (minutes >= dailyGoalMinutes) activeDates.push(dateStr);

    const weekStart = getMondayDateString(dateStr);
    const weekIdx = weekIndexByStart.get(weekStart);
    if (weekIdx !== undefined) {
      minutesByWeek[weekIdx] += minutes;
    }

    if (weekStart === currentWeekStart) {
      minutesThisWeek += minutes;
      lessonsDoneThisWeek += lessonsDone;
      sentencesShadowedThisWeek += shadowed;
    }
  }

  const overview: ProgressOverview = {
    minutesThisWeek,
    dailyGoalMinutes,
    weeklyGoalMinutes: dailyGoalMinutes * 5,
    lessonsDoneThisWeek,
    lessonsDoneTotal: Math.max(0, Math.floor(input.lessonsDoneTotal)),
    sentencesShadowedThisWeek,
    todayMinutes,
    todayGoalMet: todayMinutes >= dailyGoalMinutes,
    ...computeStreakStatus(activeDates, todayLocalDate),
  };

  // 2. Listening test results aggregation by week
  const listeningSumByWeek = new Array<number>(WEEKLY_CHART_WEEKS).fill(0);
  const listeningCountByWeek = new Array<number>(WEEKLY_CHART_WEEKS).fill(0);
  const fallbackErrorsByWeek: ListeningErrorStats[] = weekStarts.map(() => ({
    "final-sound": 0,
    "weak-form": 0,
    linking: 0,
    "number-name": 0,
    "word-miss": 0,
  }));
  const errorTotals4w: ListeningErrorStats = {
    "final-sound": 0,
    "weak-form": 0,
    linking: 0,
    "number-name": 0,
    "word-miss": 0,
  };
  const errorTotals8w: ListeningErrorStats = {
    "final-sound": 0,
    "weak-form": 0,
    linking: 0,
    "number-name": 0,
    "word-miss": 0,
  };

  for (const row of input.listeningResults) {
    const localDate = toLocalDateFromTimestamp(row.created_at, timezone);
    if (!localDate) continue;
    const weekStart = getMondayDateString(localDate);
    const weekIdx = weekIndexByStart.get(weekStart);
    if (weekIdx === undefined) continue;

    const score = toFiniteNumber(row.overall_score);
    if (score !== null) {
      listeningSumByWeek[weekIdx] += Math.max(0, Math.min(100, score));
      listeningCountByWeek[weekIdx] += 1;
    }

    const stats = normalizeErrorStats(row.error_stats);
    for (const group of LISTENING_ERROR_GROUPS) {
      const count = stats[group];
      fallbackErrorsByWeek[weekIdx][group] += count;
      errorTotals8w[group] += count;
      if (recent4WeekSet.has(weekStart)) {
        errorTotals4w[group] += count;
      }
    }
  }

  // 3. Test attempts aggregation for errorGroupRates
  type RateBucket = { correct: number; total: number };
  const attemptRatesByWeek: Array<Record<ListeningErrorGroup, RateBucket>> = weekStarts.map(
    () => ({
      "final-sound": { correct: 0, total: 0 },
      "weak-form": { correct: 0, total: 0 },
      linking: { correct: 0, total: 0 },
      "number-name": { correct: 0, total: 0 },
      "word-miss": { correct: 0, total: 0 },
    }),
  );

  for (const row of input.testAttempts) {
    if (row.type !== "gap" && row.type !== "dictation") continue;
    const localDate = toLocalDateFromTimestamp(row.created_at, timezone);
    if (!localDate) continue;
    const weekStart = getMondayDateString(localDate);
    const weekIdx = weekIndexByStart.get(weekStart);
    if (weekIdx === undefined) continue;

    if (!isPlainObject(row.answers) || !Array.isArray(row.answers.items)) continue;
    const weekBuckets = attemptRatesByWeek[weekIdx];

    if (row.type === "gap") {
      for (const item of row.answers.items) {
        if (!isPlainObject(item) || typeof item.group !== "string") continue;
        if (!ERROR_GROUP_SET.has(item.group)) continue;
        const group = item.group as ListeningErrorGroup;
        weekBuckets[group].total += 1;
        if (item.status === "correct") {
          weekBuckets[group].correct += 1;
        }
      }
    } else if (row.type === "dictation") {
      for (const item of row.answers.items) {
        if (!isPlainObject(item)) continue;
        const errorGroupsInItem = new Set<ListeningErrorGroup>();
        if (Array.isArray(item.errors)) {
          for (const err of item.errors) {
            if (!isPlainObject(err)) continue;
            const group = dictationKindToGroup(err.kind);
            if (group) errorGroupsInItem.add(group);
          }
        }
        for (const group of DICTATION_GROUPS) {
          weekBuckets[group].total += 1;
          if (!errorGroupsInItem.has(group)) {
            weekBuckets[group].correct += 1;
          }
        }
      }
    }
  }

  // 4. Speech attempts aggregation (weekly avg + 4-week phoneme trend)
  const speechSumByWeek = new Array<number>(WEEKLY_CHART_WEEKS).fill(0);
  const speechCountByWeek = new Array<number>(WEEKLY_CHART_WEEKS).fill(0);
  const phonemeWeeklyAccum = new Map<string, Map<string, { sum: number; count: number }>>();

  for (const row of input.speechAttempts) {
    const localDate = toLocalDateFromTimestamp(row.created_at, timezone);
    if (!localDate) continue;
    const weekStart = getMondayDateString(localDate);
    const weekIdx = weekIndexByStart.get(weekStart);
    if (weekIdx === undefined) continue;

    const overall = toFiniteNumber(row.overall);
    if (overall !== null) {
      speechSumByWeek[weekIdx] += Math.max(0, Math.min(100, overall));
      speechCountByWeek[weekIdx] += 1;
    }

    if (recent4WeekSet.has(weekStart)) {
      const phonemeScores = extractSpeechPhonemeScores(row.words);
      for (const entry of phonemeScores) {
        let byWeek = phonemeWeeklyAccum.get(entry.phoneme);
        if (!byWeek) {
          byWeek = new Map();
          phonemeWeeklyAccum.set(entry.phoneme, byWeek);
        }
        const bucket = byWeek.get(weekStart) ?? { sum: 0, count: 0 };
        bucket.sum += entry.score;
        bucket.count += 1;
        byWeek.set(weekStart, bucket);
      }
    }
  }

  // 5. Build 8 weekly metric points
  const weeks: WeeklyMetricPoint[] = weekStarts.map((weekStart, idx) => {
    const errorGroupRates = {} as Record<ListeningErrorGroup, number | null>;
    const resultCount = listeningCountByWeek[idx];

    for (const group of LISTENING_ERROR_GROUPS) {
      const bucket = attemptRatesByWeek[idx][group];
      if (bucket.total > 0) {
        errorGroupRates[group] = Math.round((bucket.correct / bucket.total) * 100);
      } else if (resultCount > 0) {
        const errors = fallbackErrorsByWeek[idx][group];
        errorGroupRates[group] = Math.max(0, Math.round(100 - (errors / resultCount) * 20));
      } else {
        errorGroupRates[group] = null;
      }
    }

    return {
      weekStart,
      label: formatWeekLabel(weekStart),
      minutes: minutesByWeek[idx],
      listeningAvg:
        listeningCountByWeek[idx] > 0
          ? Math.round(listeningSumByWeek[idx] / listeningCountByWeek[idx])
          : null,
      pronunciationAvg:
        speechCountByWeek[idx] > 0
          ? Math.round(speechSumByWeek[idx] / speechCountByWeek[idx])
          : null,
      errorGroupRates,
    };
  });

  // 6. Weak phonemes (>= 10 attempts, top 3 lowest avgScore)
  const mergedPhonemes = new Map<string, { attempts: number; weightedSum: number }>();
  for (const row of input.phonemeStats) {
    const ipa = normalizePhonemeToIpa(row.phoneme);
    const attempts = Math.floor(toFiniteNumber(row.attempts) ?? 0);
    const avgScore = toFiniteNumber(row.avg_score);
    if (!ipa || attempts <= 0 || avgScore === null) continue;
    const clampedScore = Math.max(0, Math.min(100, avgScore));
    const existing = mergedPhonemes.get(ipa) ?? { attempts: 0, weightedSum: 0 };
    existing.attempts += attempts;
    existing.weightedSum += clampedScore * attempts;
    mergedPhonemes.set(ipa, existing);
  }

  const normalizedStats = Array.from(mergedPhonemes.entries()).map(([phoneme, data]) => ({
    phoneme,
    attempts: data.attempts,
    avgScore: Math.round(data.weightedSum / data.attempts),
  }));

  const qualifyingPhonemes = normalizedStats
    .filter((item) => item.attempts >= WEAK_PHONEME_MIN_ATTEMPTS)
    .sort((a, b) => {
      if (a.avgScore !== b.avgScore) return a.avgScore - b.avgScore;
      if (b.attempts !== a.attempts) return b.attempts - a.attempts;
      return a.phoneme.localeCompare(b.phoneme);
    });

  const weakPhonemes: WeakPhonemeSummary[] = qualifyingPhonemes.slice(0, 3).map((item) => {
    const byWeek = phonemeWeeklyAccum.get(item.phoneme);
    const weeklyTrend: PhonemeWeeklyPoint[] = recent4WeekStarts.map((weekStart) => {
      const bucket = byWeek?.get(weekStart);
      return {
        weekStart,
        label: formatWeekLabel(weekStart),
        avgScore: bucket && bucket.count > 0 ? Math.round(bucket.sum / bucket.count) : null,
        attempts: bucket?.count ?? 0,
      };
    });

    const populated = weeklyTrend.filter((point) => point.avgScore !== null);
    const delta4w =
      populated.length >= 2
        ? (populated[populated.length - 1].avgScore ?? 0) - (populated[0].avgScore ?? 0)
        : null;

    return {
      phoneme: item.phoneme,
      attempts: item.attempts,
      avgScore: item.avgScore,
      weeklyTrend,
      delta4w,
    };
  });

  let nearThresholdPhoneme: { phoneme: string; attempts: number } | null = null;
  if (weakPhonemes.length === 0) {
    const underThreshold = normalizedStats
      .filter((item) => item.attempts > 0 && item.attempts < WEAK_PHONEME_MIN_ATTEMPTS)
      .sort((a, b) => {
        if (b.attempts !== a.attempts) return b.attempts - a.attempts;
        if (a.avgScore !== b.avgScore) return a.avgScore - b.avgScore;
        return a.phoneme.localeCompare(b.phoneme);
      });
    if (underThreshold[0]) {
      nearThresholdPhoneme = {
        phoneme: underThreshold[0].phoneme,
        attempts: underThreshold[0].attempts,
      };
    }
  }

  // 7. Top 3 listening error groups
  const has4wErrors = LISTENING_ERROR_GROUPS.some((g) => errorTotals4w[g] > 0);
  const errorTotalsSource = has4wErrors ? errorTotals4w : errorTotals8w;
  const recent4Weeks = weeks.slice(-PHONEME_TREND_WEEKS);

  const topListeningErrors: TopListeningErrorSummary[] = LISTENING_ERROR_GROUPS.map((group) => {
    const totalErrors = errorTotalsSource[group];
    const rates4w = recent4Weeks
      .map((w) => w.errorGroupRates[group])
      .filter((rate): rate is number => rate !== null);
    const rates8w = weeks
      .map((w) => w.errorGroupRates[group])
      .filter((rate): rate is number => rate !== null);
    const ratesForAvg = rates4w.length > 0 ? rates4w : rates8w;

    const accuracyRate =
      ratesForAvg.length > 0
        ? Math.round(ratesForAvg.reduce((sum, r) => sum + r, 0) / ratesForAvg.length)
        : null;
    const delta4w =
      rates4w.length >= 2 ? rates4w[rates4w.length - 1] - rates4w[0] : null;

    return {
      group,
      totalErrors,
      accuracyRate,
      delta4w,
    };
  })
    .filter((item) => item.totalErrors > 0)
    .sort((a, b) => {
      if (b.totalErrors !== a.totalErrors) return b.totalErrors - a.totalErrors;
      return (
        LISTENING_ERROR_GROUPS.indexOf(a.group) - LISTENING_ERROR_GROUPS.indexOf(b.group)
      );
    })
    .slice(0, 3);

  const hasAnyActivity =
    overview.minutesThisWeek > 0 ||
    overview.lessonsDoneTotal > 0 ||
    overview.sentencesShadowedThisWeek > 0 ||
    overview.streakDays > 0 ||
    weeks.some(
      (w) => w.minutes > 0 || w.listeningAvg !== null || w.pronunciationAvg !== null,
    ) ||
    normalizedStats.length > 0;

  return {
    timezone,
    overview,
    weeks,
    weakPhonemes,
    trackedPhonemesCount: qualifyingPhonemes.length,
    nearThresholdPhoneme,
    topListeningErrors,
    hasAnyActivity,
  };
}
