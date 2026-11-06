import { adminCopy } from "../../content/admin";

export const CHECKLIST_KEYS = ["listened", "timing", "translation", "tests", "source_license", "no_internal"] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];
export type ReviewItems = Record<ChecklistKey, boolean>;
export const SOURCES = ["original-tts", "original-recorded", "public-domain", "cc-licensed"] as const;
export const LICENSES = ["owned", "consent", "contract", "public-domain", "cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nd", "cc-by-nc-sa", "cc-by-nc-nd"] as const;
export const COMMERCIAL_LICENSES = LICENSES.slice(0, 6);
export type LessonStatus = "draft" | "published" | "archived";
export type TranscriptLine = { id: string; speaker: string; text: string; vi: string };
export type ReviewActionState = { status: "idle" } | { status: "saved" } | { status: "error"; error: string };

export function publishBlockers(input: { review: ReviewItems | null; source: string | null; license: string | null; hasContent: boolean }): string[] {
  const copy = adminCopy.review.blockers;
  const blockers: string[] = [];
  if (!input.hasContent) blockers.push(copy.content);
  const unchecked = CHECKLIST_KEYS.filter((key) => input.review?.[key] !== true).length;
  if (unchecked) blockers.push(copy.checklist(unchecked));
  if (!input.source) blockers.push(copy.source);
  if (!input.license) blockers.push(copy.license);
  else if (!COMMERCIAL_LICENSES.some((license) => license === input.license)) {
    const label = LICENSES.find((license) => license === input.license);
    blockers.push(copy.noncommercial(label ? adminCopy.review.licenses[label] : input.license));
  }
  return blockers;
}

export function reviewErrorMessage(error: { code?: string; message?: string } | null): string {
  const errors = adminCopy.review.errors;
  if (error?.code === "42501") return errors.forbidden;
  if (error?.code === "23514") return errors.check;
  if (error?.code === "P0001") {
    if (error.message === "invalid_items") return errors.invalid;
    const messages = ["not_found", "stale_version", "invalid_transition", "missing_content", "checklist_incomplete", "missing_source", "missing_license", "noncommercial_license"] as const;
    const key = messages.find((message) => message === error.message);
    if (key) return errors[key];
  }
  return errors.unknown;
}

export function parseTranscript(payload: unknown): TranscriptLine[] | null {
  if (!payload || typeof payload !== "object" || !("segments" in payload) || !Array.isArray(payload.segments)) return null;
  const lines: TranscriptLine[] = [];
  for (const segment of payload.segments) {
    if (!segment || typeof segment !== "object" || typeof segment.id !== "string" || typeof segment.speaker !== "string" || typeof segment.text !== "string") return null;
    lines.push({ id: segment.id, speaker: segment.speaker, text: segment.text, vi: typeof segment.vi === "string" ? segment.vi : "" });
  }
  return lines;
}

export function parseStatusFilter(value: unknown): LessonStatus | null {
  return value === "draft" || value === "published" || value === "archived" ? value : null;
}

export function parseGroup(value: unknown): "production" | "system" {
  return value === "system" ? "system" : "production";
}

export function formatDurationMs(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
