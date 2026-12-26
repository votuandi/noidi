import { scriptContentHash } from "./script-state";

export type AudioState = "missing" | "invalid" | "stale" | "draft" | "approved" | "modified";
export type AudioVideoMeta = {
  file: "video.mp4";
  codec: string;
  width: number;
  height: number;
  durationMs: number;
  avOffsetMs: number;
};
export type AudioView = {
  source?: "original-tts" | "original-recorded";
  provider: string; voices: Record<string, string>; ratePct: number; turnPauseMs: number;
  sentencePauseMs: number; sampleRate: number; cefr: string; wpmRange: [number, number]; scriptSha256: string | null;
  durationMs: number; speechMs: number; wordCount: number; wpm: number; lufs: number; truePeak: number; characters: number;
  warnings: { code: string; message: string }[];
  lowConfidenceThreshold?: number;
  lowConfidenceCount?: number;
  video?: AudioVideoMeta | null;
  lines: { id: string; speaker: string; startMs: number; endMs: number; text: string; words: { t: string; s: number; e: number; c?: number }[] }[];
  createdAt: string; status: "draft" | "approved";
  approval: { by: string; at: string; acceptedWarnings?: string } | null;
};
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const integer = (v: unknown): v is number => number(v) && Number.isInteger(v) && v >= 0;

export function parseAudioTranscript(value: unknown): AudioView | null {
  if (!record(value) || ![value.provider, value.cefr, value.createdAt].every((v) => typeof v === "string") ||
    (value.source !== undefined && value.source !== "original-tts" && value.source !== "original-recorded") ||
    !(typeof value.scriptSha256 === "string" || (value.source === "original-recorded" && value.scriptSha256 === null)) ||
    (value.lowConfidenceThreshold !== undefined && !number(value.lowConfidenceThreshold)) ||
    (value.lowConfidenceCount !== undefined && !integer(value.lowConfidenceCount)) ||
    !record(value.voices) || !Object.values(value.voices).every((v) => typeof v === "string") ||
    !number(value.ratePct) || ![value.turnPauseMs, value.sentencePauseMs, value.sampleRate, value.durationMs, value.speechMs, value.wordCount, value.wpm, value.characters].every(integer) ||
    !number(value.lufs) || !number(value.truePeak) || !Array.isArray(value.wpmRange) || value.wpmRange.length !== 2 || !value.wpmRange.every(integer) ||
    !["draft", "approved"].includes(String(value.status)) ||
    !Array.isArray(value.warnings) || !value.warnings.every((w: unknown) => record(w) && typeof w.code === "string" && typeof w.message === "string") ||
    !Array.isArray(value.lines) || !value.lines.every((l: unknown) => record(l) && [l.id, l.speaker, l.text].every((v) => typeof v === "string") &&
      integer(l.startMs) && integer(l.endMs) && l.endMs >= l.startMs && Array.isArray(l.words) && l.words.every((w: unknown) => record(w) && typeof w.t === "string" && integer(w.s) && integer(w.e) && w.e >= w.s && (w.c === undefined || (number(w.c) && w.c >= 0 && w.c <= 1))))) return null;
  let video: AudioVideoMeta | null | undefined = undefined;
  if (value.video !== undefined && value.video !== null) {
    const v = value.video;
    if (!record(v) || v.file !== "video.mp4" || typeof v.codec !== "string" || !v.codec.trim() ||
      !integer(v.width) || v.width <= 0 || !integer(v.height) || v.height <= 0 ||
      !integer(v.durationMs) || v.durationMs <= 0 || !integer(v.avOffsetMs)) return null;
    video = {
      file: "video.mp4",
      codec: v.codec,
      width: v.width,
      height: v.height,
      durationMs: v.durationMs,
      avOffsetMs: v.avOffsetMs,
    };
  }
  let approval: AudioView["approval"] = null;
  if (value.approval !== undefined && value.approval !== null) {
    const a = value.approval;
    if (!record(a) || typeof a.by !== "string" || typeof a.at !== "string" || typeof a.sha256 !== "string" ||
      (a.acceptedWarnings !== undefined && typeof a.acceptedWarnings !== "string")) return null;
    approval = { by: a.by, at: a.at, ...(typeof a.acceptedWarnings === "string" ? { acceptedWarnings: a.acceptedWarnings } : {}) };
  }
  return { ...value, ...(video !== undefined ? { video } : {}), approval } as AudioView;
}

export function audioState(raw: Record<string, unknown> | null, view: AudioView | null, script: Record<string, unknown> | null, hasM4a: boolean): AudioState {
  if (!raw) return "missing";
  if (!view || !hasM4a) return "invalid";
  const isFreeRecorded = view.source === "original-recorded" && view.scriptSha256 === null;
  if (!isFreeRecorded && (!script || view.scriptSha256 !== scriptContentHash(script))) return "stale";
  if (raw.status !== "approved") return "draft";
  return record(raw.approval) && raw.approval.sha256 === scriptContentHash(raw) ? "approved" : "modified";
}

export function formatClock(ms: number): string {
  const tenths = Math.floor(ms / 100);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")},${tenths % 10}`;
}
