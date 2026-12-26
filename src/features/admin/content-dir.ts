import { lstat, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import { scriptState, type ScriptState } from "./script-state";
import { audioState, parseAudioTranscript, type AudioState } from "./audio-state";

import { annotationState, parseAnnotations, type AnnotationState } from "./annotation-state";

export type { ScriptState } from "./script-state";
export type ProductionLessonSummary = {
  slug: string;
  title: string | null;
  cefr: string | null;
  accents: string[];
  source: "original-tts" | "original-recorded";
  script: ScriptState | "missing" | "invalid";
  audio: AudioState;
  captions: AnnotationState;
  briefValid: boolean;
  updatedAt: Date;
};
export type ContentResult<T> = { kind: "ok"; data: T } | { kind: "unavailable" };
export type BriefView = {
  topic: string; title: string; situation: string; cefr: string;
  speakers: { id: string; name: string; accent: string; role: string }[];
  focus: string[];
};
export type ScriptView = {
  lines: { id: string; speaker: string; text: string }[];
  speakers: BriefView["speakers"];
  vocab: { term: string; lineId: string }[];
  keyPoints: string[];
  focus: { point: string; lineIds: string[] }[];
};
export type ProductionLessonDetail = ProductionLessonSummary & {
  brief: BriefView | null;
  scriptData: ScriptView | null;
  approval: { by: string; at: string } | null;
};

export function resolveContentRoot(env: string | undefined, cwd: string): string {
  return env?.trim() ? (path.isAbsolute(env) ? env : path.resolve(cwd, env)) : path.resolve(cwd, "content/lessons");
}

export function isValidSlug(slug: string): boolean {
  return slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function speakers(value: unknown): value is BriefView["speakers"] {
  return Array.isArray(value) && value.every((item: unknown) => record(item) &&
    [item.id, item.name, item.accent, item.role].every((field) => typeof field === "string"));
}
function briefView(value: unknown): BriefView | null {
  if (!record(value) || typeof value.topic !== "string" || typeof value.title !== "string" ||
    typeof value.situation !== "string" || typeof value.cefr !== "string" || !speakers(value.speakers) || !strings(value.focus)) return null;
  return { topic: value.topic, title: value.title, situation: value.situation, cefr: value.cefr, speakers: value.speakers, focus: value.focus };
}
function scriptView(value: unknown): ScriptView | null {
  if (!record(value) || !speakers(value.speakers) || !strings(value.keyPoints) ||
    !Array.isArray(value.lines) || !value.lines.every((line: unknown) => record(line) &&
      typeof line.id === "string" && typeof line.speaker === "string" && typeof line.text === "string") ||
    !Array.isArray(value.vocab) || !value.vocab.every((word: unknown) => record(word) && typeof word.term === "string" && typeof word.lineId === "string") ||
    !Array.isArray(value.focus) || !value.focus.every((focus: unknown) => record(focus) && typeof focus.point === "string" && strings(focus.lineIds))) return null;
  return { lines: value.lines, speakers: value.speakers, vocab: value.vocab, keyPoints: value.keyPoints, focus: value.focus };
}
// Thư mục gốc do người dùng cấu hình được phép là symlink/junction; thư mục bài thì không.
async function isRootDirectory(root: string): Promise<boolean> {
  try { return (await stat(root)).isDirectory(); } catch { return false; }
}
async function isOwnDirectory(dir: string): Promise<boolean> {
  try { return (await lstat(dir)).isDirectory(); } catch { return false; }
}
type FileValue = { kind: "missing" } | { kind: "invalid" } | { kind: "ok"; value: unknown };
async function readValue(dir: string, name: string): Promise<FileValue> {
  try {
    const file = path.join(dir, name);
    const info = await lstat(file);
    if (!info.isFile()) return { kind: "invalid" };
    const text = await readFile(file, "utf8");
    return { kind: "ok", value: name.endsWith("yaml") ? parse(text) : JSON.parse(text) };
  } catch (error) {
    return record(error) && error.code === "ENOENT" ? { kind: "missing" } : { kind: "invalid" };
  }
}
async function detail(dir: string, slug: string): Promise<ProductionLessonDetail | null> {
  const [annotationFile, briefFile, scriptFile, entries, audioFile, hasM4a] = await Promise.all([
    readValue(dir, "annotations.json"),
    readValue(dir, "brief.yaml"), readValue(dir, "script.json"), readdir(dir, { withFileTypes: true }).catch(() => []),
    readValue(path.join(dir, "audio"), "transcript.json"), lstat(path.join(dir, "audio/audio.m4a")).then((s) => s.isFile()).catch(() => false),
  ]);
  if (briefFile.kind === "missing" && scriptFile.kind === "missing") return null;
  const brief = briefFile.kind === "ok" ? briefView(briefFile.value) : null;
  const scriptData = scriptFile.kind === "ok" ? scriptView(scriptFile.value) : null;
  const raw = scriptFile.kind === "ok" && record(scriptFile.value) ? scriptFile.value : null;
  const approval = raw && record(raw.approval) && typeof raw.approval.by === "string" && typeof raw.approval.at === "string"
    ? { by: raw.approval.by, at: raw.approval.at } : null;
  const times = await Promise.all(entries.filter((entry) => entry.isFile() && !entry.isSymbolicLink()).map(async (entry) => {
    try { return (await lstat(path.join(dir, entry.name))).mtimeMs; } catch { return 0; }
  }));
  const parsedAudio = audioFile.kind === "ok" ? parseAudioTranscript(audioFile.value) : null;
  return {
    slug, title: brief?.title ?? null, cefr: brief?.cefr ?? (raw && typeof raw.cefr === "string" ? raw.cefr : null),
    accents: [...new Set((brief?.speakers.length ? brief.speakers : scriptData?.speakers ?? []).map((speaker) => speaker.accent))],
    source: parsedAudio?.source === "original-recorded" ? "original-recorded" : "original-tts",
    script: scriptFile.kind === "missing" ? "missing" : scriptData && raw ? scriptState(raw) : "invalid",
    audio: audioFile.kind === "missing" ? "missing" : audioState(audioFile.kind === "ok" && record(audioFile.value) ? audioFile.value : {},
      parsedAudio, raw, hasM4a),
    captions: annotationState(annotationFile.kind === "missing" ? null : annotationFile.kind === "ok" && record(annotationFile.value) ? annotationFile.value : {},
      annotationFile.kind === "ok" ? parseAnnotations(annotationFile.value) : null,
      parsedAudio?.lines ?? null),
    briefValid: brief !== null, updatedAt: new Date(Math.max(0, ...times)), brief, scriptData, approval,
  };
}

export async function listLessons(root: string): Promise<ContentResult<ProductionLessonSummary[]>> {
  if (!await isRootDirectory(root)) return { kind: "unavailable" };
  try {
    const entries = await readdir(root, { withFileTypes: true });
    const lessons = await Promise.all(entries.filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && isValidSlug(entry.name))
      .map((entry) => detail(path.join(root, entry.name), entry.name)));
    return { kind: "ok", data: lessons.filter((lesson) => lesson !== null).map(({ brief: _brief, scriptData: _script, approval: _approval, ...summary }) => summary)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()) };
  } catch { return { kind: "unavailable" }; }
}

export async function readLesson(root: string, slug: string): Promise<ContentResult<ProductionLessonDetail> | { kind: "not-found" }> {
  if (!isValidSlug(slug)) return { kind: "not-found" };
  const dir = path.resolve(root, slug);
  const relative = path.relative(path.resolve(root), dir);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return { kind: "not-found" };
  if (!await isRootDirectory(root)) return { kind: "unavailable" };
  if (!await isOwnDirectory(dir)) return { kind: "not-found" };
  const data = await detail(dir, slug);
  return data ? { kind: "ok", data } : { kind: "not-found" };
}
