import { playerCopy } from "../../content/player";
export const STEP_MS = 10;
export type TranscriptEdit = { id: string; text: string; words: { t: string; s: number; e: number }[] };
export type SaveTranscriptInput = { slug: string; source: "local" | "db"; base: string; segments: TranscriptEdit[] };
export type EditIssue = { segmentId: string; wordIndex: number | null; code: "order" | "overlap" | "bounds" | "align" | "text" };
const letters = /[\p{L}\p{N}]/u;
export function alignWords(text: string, words: { t: string }[]): { start: number; end: number }[] | null {
  const haystack = text.replaceAll("’", "'").toLowerCase();
  const spans = []; let cursor = 0;
  for (const word of words) {
    const token = word.t.replaceAll("’", "'").toLowerCase();
    const needle = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    const start = needle ? haystack.indexOf(needle, cursor) : cursor;
    if (start < 0 || letters.test(haystack.slice(cursor, start))) return null;
    const end = start + needle.length; spans.push({ start, end }); cursor = end;
  }
  return letters.test(haystack.slice(cursor)) ? null : spans;
}
export function editIssues(edit: TranscriptEdit, bounds: { startMs: number; endMs: number }): EditIssue[] {
  const issues: EditIssue[] = [];
  const add = (code: EditIssue["code"], wordIndex: number | null) => issues.push({ segmentId: edit.id, code, wordIndex });
  if (!edit.text.trim() || edit.text.trim().length > 400) add("text", null);
  edit.words.forEach((word, i) => { if (!word.t.trim() || word.t.length > 60) add("text", i); });
  if (!alignWords(edit.text, edit.words)) add("align", null);
  edit.words.forEach((word, i) => {
    if (!Number.isSafeInteger(word.s) || !Number.isSafeInteger(word.e) || word.s < 0 || word.e < 0 || word.s >= word.e) add("order", i);
    if (i && edit.words[i - 1].e > word.s) add("overlap", i);
    if (word.s < bounds.startMs || word.e > bounds.endMs) add("bounds", i);
  });
  return issues;
}
export function issueMessage(issue: EditIssue, ctx: { word: string; sentence: number }): string {
  return playerCopy.edit.errors[issue.code].replace("{t}", () => ctx.word).replace("{n}", () => String(ctx.sentence));
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export function parseSaveTranscriptInput(value: unknown): SaveTranscriptInput | null {
  if (!object(value) || typeof value.slug !== "string" || value.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(value.slug) || (value.source !== "local" && value.source !== "db") || typeof value.base !== "string" || !value.base.length || value.base.length > 64 || !Array.isArray(value.segments) || !value.segments.length || value.segments.length > 200) return null;
  const ids = new Set<string>();
  for (const edit of value.segments) {
    if (!object(edit) || typeof edit.id !== "string" || !/^s[1-9][0-9]*$/.test(edit.id) || ids.has(edit.id) || typeof edit.text !== "string" || !Array.isArray(edit.words) || !edit.words.length) return null;
    ids.add(edit.id);
    for (const word of edit.words) if (!object(word) || typeof word.t !== "string" || !Number.isSafeInteger(word.s) || !Number.isSafeInteger(word.e)) return null;
  }
  return value as SaveTranscriptInput;
}
export function applyTranscriptEdits(payload: unknown, edits: TranscriptEdit[]): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  const fail = (error = playerCopy.edit.errors.shape) => ({ ok: false as const, error });
  if (!object(payload) || !Array.isArray(payload.segments)) return fail();
  const copy = structuredClone(payload);
  const segments = copy.segments as unknown[];
  for (const edit of edits) {
    const index = segments.findIndex(s => object(s) && s.id === edit.id);
    const segment = segments[index];
    if (!object(segment) || !Array.isArray(segment.words) || segment.words.length !== edit.words.length || !segment.words.every(object) || !Number.isSafeInteger(segment.startMs) || !Number.isSafeInteger(segment.endMs)) return fail();
    const issue = editIssues(edit, { startMs: segment.startMs as number, endMs: segment.endMs as number })[0];
    if (issue) return fail(issueMessage(issue, { word: edit.words[issue.wordIndex ?? 0]?.t ?? "", sentence: index + 1 }));
    segment.text = edit.text;
    segment.words = segment.words.map((word, i) => ({ ...word as Record<string, unknown>, t: edit.words[i].t, s: edit.words[i].s, e: edit.words[i].e }));
  }
  return { ok: true, payload: copy };
}
