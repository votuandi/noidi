import type { VocabCard } from "../vocab/cards";
import { createHash } from "node:crypto";
import { canonicalJson, scriptContentHash } from "./script-state";
import type { AudioView } from "./audio-state";
import { localSegments } from "./preview";
import type { PlayerSegment } from "../player/controls";

export type AnnotationState = "missing" | "invalid" | "stale" | "draft" | "approved" | "modified";
export type AnnotationWord = { t: string; ipa: string; ipaSource: "cmudict" | "compound" | "llm" | "manual" | "missing"; weak: boolean; linkNext: boolean; manual: ("ipa" | "weak" | "linkNext")[] };
export type AnnotationView = {
  transcriptSha256: string;
  generator: { provider: string; model: string; effort: string; createdAt: string; inputTokens: number; outputTokens: number };
  segments: { id: string; vi: string; viManual: boolean; words: AnnotationWord[] }[];
  vocab: { term: string; ipa: string; vi: string; segmentId: string; startMs: number | null; endMs: number | null }[];
  vocabManual: boolean; status: "draft" | "approved"; approval: { by: string; at: string } | null;
};
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const strings = (...v: unknown[]) => v.every((s) => typeof s === "string");
export function parseAnnotations(value: unknown): AnnotationView | null {
  if (!record(value) || typeof value.transcriptSha256 !== "string" || !record(value.generator) ||
    !strings(value.generator.provider, value.generator.model, value.generator.effort, value.generator.createdAt) ||
    !integer(value.generator.inputTokens) || !integer(value.generator.outputTokens) || typeof value.vocabManual !== "boolean" ||
    !["draft", "approved"].includes(String(value.status)) || !Array.isArray(value.segments) ||
    !value.segments.every((s: unknown) => record(s) && strings(s.id, s.vi) && typeof s.viManual === "boolean" && Array.isArray(s.words) &&
      s.words.every((w: unknown) => record(w) && strings(w.t, w.ipa) &&
        ["cmudict", "compound", "llm", "manual", "missing"].includes(String(w.ipaSource)) &&
        (w.ipa === "") === (w.ipaSource === "missing") && typeof w.weak === "boolean" && typeof w.linkNext === "boolean" &&
        Array.isArray(w.manual) && w.manual.every((m) => ["ipa", "weak", "linkNext"].includes(m)))) ||
    !Array.isArray(value.vocab) || !value.vocab.every((v: unknown) => record(v) && strings(v.term, v.ipa, v.vi, v.segmentId) &&
      ((v.startMs === null && v.endMs === null) || (integer(v.startMs) && integer(v.endMs) && v.endMs >= v.startMs)))) return null;
  let approval: AnnotationView["approval"] = null;
  if (value.approval !== undefined && value.approval !== null) {
    if (!record(value.approval) || !strings(value.approval.by, value.approval.at, value.approval.sha256)) return null;
    approval = { by: value.approval.by as string, at: value.approval.at as string };
  }
  return { transcriptSha256: value.transcriptSha256, generator: value.generator, segments: value.segments,
    vocab: value.vocab, vocabManual: value.vocabManual, status: value.status, approval } as AnnotationView;
}
export function transcriptHash(lines: AudioView["lines"]): string {
  return createHash("sha256").update(canonicalJson(lines.map((l) => ({ id: l.id, text: l.text, words: l.words.map(({ t, s, e }) => ({ t, s, e })) }))), "utf8").digest("hex");
}
export function annotationState(raw: Record<string, unknown> | null, view: AnnotationView | null, lines: AudioView["lines"] | null): AnnotationState {
  if (!raw) return "missing";
  if (!view || !lines) return "invalid";
  if (view.transcriptSha256 !== transcriptHash(lines)) return "stale";
  if (view.segments.length !== lines.length || view.segments.some((s, i) => s.id !== lines[i].id || s.words.length !== lines[i].words.length)) return "invalid";
  if (view.status !== "approved") return "draft";
  return record(raw.approval) && raw.approval.sha256 === scriptContentHash(raw) ? "approved" : "modified";
}
export function annotatedSegments(lines: AudioView["lines"], speakers: { id: string; name: string }[], view: AnnotationView): PlayerSegment[] {
  const annotations = new Map(view.segments.map((s) => [s.id, s]));
  return localSegments(lines, speakers).map((s) => {
    const ann = annotations.get(s.id);
    return { ...s, vi: ann?.vi ?? null, words: s.words.map((w, i) => ({ ...w, stress: ann?.words[i]?.ipa.includes("ˈ") ?? false,
      weak: ann?.words[i]?.weak ?? false, linkNext: ann?.words[i]?.linkNext ?? false })) };
  });
}
export function reviewWords(view: AnnotationView) {
  return view.segments.flatMap((s) => s.words.flatMap((w, wordIndex) => w.ipaSource === "llm" || w.ipaSource === "missing" ? [{ ...w, segmentId: s.id, wordIndex }] : []));
}
export function manualCount(view: AnnotationView): number {
  return view.segments.reduce((n, s) => n + Number(s.viManual) + s.words.filter((w) => w.manual.length > 0).length, Number(view.vocabManual));
}

/** Preview chỉ trộn chú thích khớp transcript hiện tại (không trộn khi cũ/hỏng/thiếu). */
export function usableForPreview(state: AnnotationState): boolean {
  return state === "draft" || state === "approved" || state === "modified";
}

export function annotatedVocab(view: AnnotationView): VocabCard[] {
  return view.vocab.map(v => {
    const valid = integer(v.startMs) && integer(v.endMs) && v.endMs > v.startMs;
    return { term: v.term, ipa: v.ipa, vi: v.vi, segmentId: v.segmentId, startMs: valid ? v.startMs : null, endMs: valid ? v.endMs : null };
  });
}
