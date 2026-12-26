import { accentLabel, topicLabel } from "../../content/library";

export type Cefr = "A2" | "B1" | "B2";
export const CEFRS: readonly Cefr[] = ["A2", "B1", "B2"];
export type DurationBucket = "short" | "medium" | "long";
export const DURATION_BUCKETS: readonly DurationBucket[] = ["short", "medium", "long"];
export const durationBucket = (ms: number): DurationBucket => ms < 60_000 ? "short" : ms <= 120_000 ? "medium" : "long";
export type LibraryFilters = { topic: string | null; cefr: Cefr | null; accent: string | null; duration: DurationBucket | null };
export const EMPTY_FILTERS: LibraryFilters = { topic: null, cefr: null, accent: null, duration: null };
export type LibraryLessonBase = {
  id: string; slug: string; title: string; situation: string | null; topic: string;
  cefr: Cefr; accent: string; durationMs: number; wpm: number; source?: string | null;
};
export function parseFilters(params: URLSearchParams): LibraryFilters {
  const topic = params.get("topic"), cefr = params.get("cefr"), accent = params.get("accent"), duration = params.get("duration");
  return {
    topic: topic && topic.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(topic) ? topic : null,
    cefr: CEFRS.includes(cefr as Cefr) ? cefr as Cefr : null,
    accent: accent && /^en-[A-Z]{2}$/.test(accent) ? accent : null,
    duration: DURATION_BUCKETS.includes(duration as DurationBucket) ? duration as DurationBucket : null,
  };
}
export function serializeFilters(f: LibraryFilters): string {
  const params = new URLSearchParams();
  for (const key of ["topic", "cefr", "accent", "duration"] as const) if (f[key] !== null) params.set(key, f[key]);
  return params.toString();
}
export const hasFilters = (f: LibraryFilters): boolean => Object.values(f).some(v => v !== null);
export function filterLessons<T extends LibraryLessonBase>(lessons: T[], f: LibraryFilters): T[] {
  return lessons.filter(l => (f.topic === null || l.topic === f.topic) &&
    (f.cefr === null || l.cefr === f.cefr) && (f.accent === null || l.accent === f.accent) &&
    (f.duration === null || durationBucket(l.durationMs) === f.duration));
}
// Giá trị đang chọn (từ URL/localStorage) luôn có chip, kể cả khi không còn bài nào khớp, để người học thấy và bỏ được lọc.
export function filterOptions(lessons: LibraryLessonBase[], selected: LibraryFilters = EMPTY_FILTERS) {
  const durations = new Set(lessons.map(l => durationBucket(l.durationMs)));
  if (selected.duration) durations.add(selected.duration);
  const withSelected = (values: string[], value: string | null) => value ? [...new Set([...values, value])] : values;
  return {
    topics: [...new Set(withSelected(lessons.map(l => l.topic), selected.topic))].sort((a,b) => topicLabel(a).localeCompare(topicLabel(b), "vi")),
    cefrs: [...CEFRS],
    accents: [...new Set(withSelected(lessons.map(l => l.accent), selected.accent))].sort((a,b) => accentLabel(a).localeCompare(accentLabel(b), "vi")),
    durations: DURATION_BUCKETS.filter(d => durations.has(d)),
  };
}
export function sortLessons<T extends LibraryLessonBase>(lessons: T[]): T[] {
  return [...lessons].sort((a,b) => CEFRS.indexOf(a.cefr) - CEFRS.indexOf(b.cefr) || a.title.localeCompare(b.title, "vi"));
}
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export const FILTER_STORAGE_KEY = "noidi.library.filters.v1";
export function readStoredFilters(storage: Pick<Storage, "getItem"> | null): LibraryFilters | null {
  try {
    const raw = storage?.getItem(FILTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseFilters(new URLSearchParams(raw));
    return hasFilters(parsed) ? parsed : null;
  } catch { return null; }
}
export function writeStoredFilters(storage: Pick<Storage, "setItem" | "removeItem"> | null, f: LibraryFilters): void {
  try {
    if (hasFilters(f)) storage?.setItem(FILTER_STORAGE_KEY, serializeFilters(f));
    else storage?.removeItem(FILTER_STORAGE_KEY);
  } catch { /* Storage có thể bị trình duyệt chặn. */ }
}
