export type AdminLearnerSortKey = "lastActiveAt" | "joinedAt" | "minutes7d" | "lessonsDone" | "email";

export type AdminLearnerFilter = "all" | "inactive3d";

export type AdminLearnerRow = {
  id: string;
  email: string;
  joinedAt: string;
  listenLevel: string | null;
  speakLevel: string | null;
  lastActiveDate: string | null;
  minutes7d: number;
  lessonsDone: number;
  isAdmin: boolean;
  inactive3d: boolean;
};

export type AdminBetaMetrics = {
  activeLearners7d: number;
  totalMinutes7d: number;
  avgMinutes7d: number;
  day7EligibleCount: number;
  day7RetainedCount: number;
  day7RetentionPercent: number | null;
};

export function formatVnDateString(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

function midnight(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function diffCalendarDays(fromYmd: string, toYmd: string) {
  return (midnight(toYmd) - midnight(fromYmd)) / 86_400_000;
}

export function isInactiveForDays(lastActiveDate: string | null, todayDate: string, thresholdDays = 3) {
  return lastActiveDate === null || diffCalendarDays(lastActiveDate, todayDate) >= thresholdDays;
}

export function normalizeEmailConfirm(email: string) {
  return email.trim().toLowerCase();
}

export function maskEmailForAudit(email: string) {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return (at === 1 ? "*" : email[0] + "***") + email.slice(at);
}

/** Che email người học nếu vô tình xuất hiện trong lý do xóa (không phân biệt hoa/thường). */
export function sanitizeAuditReason(reason: string | null, targetEmail: string): string | null {
  if (!reason) return null;
  const trimmedEmail = targetEmail.trim();
  if (!trimmedEmail) return reason;
  const escaped = trimmedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return reason.replace(new RegExp(escaped, "gi"), maskEmailForAudit(trimmedEmail));
}

export type Signup = { id: string; signupDate: string };
export type Activity = { userId: string; date: string; minutes: number; hasActivity: boolean };

export function computeBetaMetrics(users: Signup[], activities: Activity[], today: string): AdminBetaMetrics {
  const eligible = new Map(
    users.filter((u) => diffCalendarDays(u.signupDate, today) >= 7).map((u) => [u.id, u.signupDate]),
  );
  const active = new Set<string>();
  const retained = new Set<string>();
  let totalMinutes7d = 0;
  for (const row of activities) {
    if (!row.hasActivity || row.date > today) continue;
    if (diffCalendarDays(row.date, today) < 7) {
      active.add(row.userId);
      totalMinutes7d += row.minutes;
    }
    const signup = eligible.get(row.userId);
    if (signup && diffCalendarDays(signup, row.date) >= 7) retained.add(row.userId);
  }
  return {
    activeLearners7d: active.size,
    totalMinutes7d,
    avgMinutes7d: active.size ? Math.round(totalMinutes7d / active.size) : 0,
    day7EligibleCount: eligible.size,
    day7RetainedCount: retained.size,
    day7RetentionPercent: eligible.size ? Math.round((retained.size / eligible.size) * 100) : null,
  };
}

export function filterAndSortLearners(
  rows: AdminLearnerRow[],
  options: {
    filter: AdminLearnerFilter;
    query: string;
    sortBy: AdminLearnerSortKey;
    sortDir: "asc" | "desc";
  },
) {
  const { filter, query, sortBy, sortDir } = options;
  const needle = normalizeEmailConfirm(query);
  const key = sortBy === "lastActiveAt" ? "lastActiveDate" : sortBy;
  return rows
    .filter((row) => (filter === "all" || row.inactive3d) && row.email.toLowerCase().includes(needle))
    .sort((a, b) => {
      const left = a[key] ?? "";
      const right = b[key] ?? "";
      const order =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));
      return sortDir === "asc" ? order : -order;
    });
}
