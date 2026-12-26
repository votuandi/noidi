export const DAILY_GOAL_OPTIONS = [10, 15, 20] as const;
export const COMMON_TIMEZONES: readonly { value: string; label: string }[] = [
  "Asia/Ho_Chi_Minh",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
].map((value) => ({ value, label: value }));
export function parseDailyMinutes(value: unknown) {
  return (
    DAILY_GOAL_OPTIONS.find((n) => value === n || value === String(n)) ?? null
  );
}
export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 100 || /^[+-]/.test(tz))
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
export function parseReminderTime(value: unknown) {
  return typeof value === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)
    ? value.slice(0, 5)
    : null;
}
export function isReminderDueNow({
  reminderTime,
  timezone,
  now = new Date(),
  windowMinutes = 60,
}: {
  reminderTime: string;
  timezone: string;
  now?: Date;
  windowMinutes?: number;
}) {
  const time = parseReminderTime(reminderTime);
  if (!time || !isValidTimezone(timezone))
    return { due: false, localDate: "", localMinutes: 0 };
  const [localDate, clock] = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .split(" ");
  const minutes = (t: string) =>
    Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const localMinutes = minutes(clock);
  const targetMinutes = minutes(time);
  const minutesSinceTarget = (localMinutes - targetMinutes + 1440) % 1440;
  const due = minutesSinceTarget < windowMinutes;
  if (due && localMinutes < targetMinutes) {
    const day = new Date(localDate + "T00:00:00Z");
    day.setUTCDate(day.getUTCDate() - 1);
    return { due, localMinutes, localDate: day.toISOString().slice(0, 10) };
  }
  return { due, localMinutes, localDate };
}
