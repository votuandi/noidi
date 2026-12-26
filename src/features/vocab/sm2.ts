import { vocabNotebookCopy as copy } from "../../content/vocab";

export type Sm2Rating = "again" | "hard" | "good" | "easy";
export type Sm2State = { ease: number; intervalDays: number };
export type Sm2Result = Sm2State & { dueAt: Date };
export const SM2_MIN_EASE = 1.3;
export const SM2_MAX_EASE = 3;
export const SM2_MAX_INTERVAL_DAYS = 365;
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
export const SM2_AGAIN_DELAY_MS = 10 * minute;

export function isSm2Rating(value: unknown): value is Sm2Rating {
  return value === "again" || value === "hard" || value === "good" || value === "easy";
}

function clampEase(value: number) {
  return Math.min(SM2_MAX_EASE, Math.max(SM2_MIN_EASE, value));
}

export function computeSm2Review(state: Sm2State, rating: Sm2Rating, now = new Date()): Sm2Result {
  const ease = clampEase(Number.isFinite(state.ease) ? state.ease : 2.5);
  const prev = Math.max(0, Number.isFinite(state.intervalDays) ? Math.round(state.intervalDays) : 0);
  const delta = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 }[rating];
  let days: number;
  switch (rating) {
    case "again": days = 0; break;
    case "hard": days = Math.max(1, Math.round(prev * 1.2)); break;
    case "good": days = prev === 0 ? 1 : prev === 1 ? 6 : Math.round(prev * ease); break;
    case "easy": days = prev === 0 ? 4 : Math.max(prev + 1, Math.round(prev * ease * 1.3)); break;
  }
  const intervalDays = Math.min(days, SM2_MAX_INTERVAL_DAYS);
  return {
    ease: clampEase(Math.round((ease + delta) * 100) / 100),
    intervalDays,
    dueAt: new Date(now.getTime() + (intervalDays * day || SM2_AGAIN_DELAY_MS)),
  };
}

export function formatNextInterval(result: Sm2Result, _now?: Date): string {
  return result.intervalDays ? copy.days(result.intervalDays) : copy.minutes(SM2_AGAIN_DELAY_MS / minute);
}

export function formatDueBadge(dueAtIso: string, now = new Date()) {
  const diff = Date.parse(dueAtIso) - now.getTime();
  if (diff <= 0) return { isDue: true, label: copy.status.due };
  const time = diff < hour ? copy.minutes(Math.ceil(diff / minute))
    : diff < day ? copy.hours(Math.ceil(diff / hour)) : copy.days(Math.ceil(diff / day));
  return { isDue: false, label: copy.later(time) };
}
