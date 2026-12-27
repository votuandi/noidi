export const SESSION_SOURCES = ["today", "library", "other"] as const;
export type SessionSource = (typeof SESSION_SOURCES)[number];

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 80;
const FALLBACK_DAILY_GOAL_MINUTES = 15;

export function isValidLessonSlug(raw: unknown): raw is string {
  return (
    typeof raw === "string" &&
    raw.length > 0 &&
    raw.length <= MAX_SLUG_LENGTH &&
    SLUG_RE.test(raw)
  );
}

export function parseSessionSource(raw: unknown): SessionSource {
  if (raw === "today" || raw === "library") return raw;
  return "other";
}

export function parseLessonSessionBody(
  text: string,
): { slug: string; source: SessionSource } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 2 || !("slug" in record) || !("source" in record)) {
    return null;
  }

  const { slug, source } = record;
  if (!isValidLessonSlug(slug)) {
    return null;
  }

  if (
    typeof source !== "string" ||
    !(SESSION_SOURCES as readonly string[]).includes(source)
  ) {
    return null;
  }

  return {
    slug,
    source: source as SessionSource,
  };
}

export function computeTodaySessionSharePercent(
  todaySessions: number,
  totalSessions: number,
): number | null {
  if (!Number.isFinite(totalSessions) || totalSessions <= 0) {
    return null;
  }
  const safeToday = Number.isFinite(todaySessions) ? todaySessions : 0;
  const pct = Math.round((safeToday / totalSessions) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function computeGoalProgressPercent(
  todayMinutes: number,
  dailyGoalMinutes: number,
): number {
  const goal =
    Number.isFinite(dailyGoalMinutes) && dailyGoalMinutes > 0
      ? dailyGoalMinutes
      : FALLBACK_DAILY_GOAL_MINUTES;
  const mins = Number.isFinite(todayMinutes) && todayMinutes > 0 ? todayMinutes : 0;
  const pct = Math.round((mins / goal) * 100);
  return Math.max(0, Math.min(100, pct));
}
