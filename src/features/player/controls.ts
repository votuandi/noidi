export type PlayerWord = { t: string; s: number; e: number; stress: boolean; weak: boolean; linkNext: boolean; ipa?: string; c?: number };
export type PlayerSegment = { id: string; speaker: string; speakerLabel: string; startMs: number; endMs: number; text: string; vi: string | null; words: PlayerWord[] };
export type PlayerLesson = { slug: string; title: string; audioUrl: string; videoUrl?: string | null; durationMs: number; annotated: boolean; segments: PlayerSegment[] };
export const SPEEDS = [0.5, 0.75, 0.9, 1, 1.1, 1.25] as const;
export type Speed = typeof SPEEDS[number];
export function nextSpeed(speed: Speed): Speed { return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; }
export function parseSpeed(raw: string | null): Speed { const value = Number(raw); return SPEEDS.includes(value as Speed) ? value as Speed : 1; }
export function segmentIndexAt(segments: { startMs: number; endMs: number }[], ms: number): number {
  if (!segments.length) return -1;
  const index = segments.findIndex(segment => ms < segment.endMs);
  return index < 0 ? segments.length - 1 : index;
}
export type Loop = { kind: "none" } | { kind: "sentence" } | { kind: "pendingB"; a: number } | { kind: "ab"; a: number; b: number };
export function pressAB(loop: Loop, current: number): Loop {
  if (loop.kind === "ab") return { kind: "none" };
  if (loop.kind === "pendingB") return { kind: "ab", a: Math.min(loop.a, current), b: Math.max(loop.a, current) };
  return { kind: "pendingB", a: current };
}
export function loopRange(loop: Loop, segments: { startMs: number; endMs: number }[], current: number): { startMs: number; endMs: number } | null {
  const a = loop.kind === "sentence" ? current : loop.kind === "ab" ? loop.a : -1;
  const b = loop.kind === "ab" ? loop.b : a;
  return segments[a] && segments[b] ? { startMs: segments[a].startMs, endMs: segments[b].endMs } : null;
}
export type KeyAction = "toggle" | "prev" | "next" | "repeat" | "speed" | "captions" | null;
export function keyAction(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: { tagName?: string; isContentEditable?: boolean; type?: string } | null }): KeyAction {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName?.toUpperCase() ?? "")) return null;
  switch (e.key) { case " ": return "toggle"; case "ArrowLeft": return "prev"; case "ArrowRight": return "next"; case "r": case "R": return "repeat"; case "s": case "S": return "speed"; case "c": case "C": return "captions"; default: return null; }
}
export function segmentsFromPayload(payload: unknown): { segments: PlayerSegment[]; annotated: boolean } | null {
  if (!payload || typeof payload !== "object" || !("segments" in payload) || !Array.isArray(payload.segments)) return null;
  const speakers = "speakers" in payload && Array.isArray(payload.speakers) ? payload.speakers.filter((s): s is { id: string; name: string } => !!s && typeof s === "object" && typeof s.id === "string" && typeof s.name === "string" && !!s.name.trim()) : [];
  const segments: PlayerSegment[] = [];
  let annotated = false;
  for (const value of payload.segments) {
    if (!value || typeof value !== "object") return null;
    const { id, speaker, startMs, endMs, text, vi, words } = value;
    if (typeof id !== "string" || typeof speaker !== "string" || !/^[A-Z]$/.test(speaker) || !Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs < 0 || endMs < 0 || typeof text !== "string" || !text.trim() || (vi !== undefined && typeof vi !== "string") || !Array.isArray(words) || !words.length) return null;
    const parsed: PlayerWord[] = [];
    for (const word of words) {
      if (!word || typeof word !== "object" || typeof word.t !== "string" || !word.t.trim() || !Number.isSafeInteger(word.s) || !Number.isSafeInteger(word.e) || word.s < 0 || word.e < 0 || (word.ipa !== undefined && typeof word.ipa !== "string") || (word.weak !== undefined && typeof word.weak !== "boolean") || (word.linkNext !== undefined && typeof word.linkNext !== "boolean")) return null;
      if (word.ipa !== undefined) annotated = true;
      parsed.push({ t: word.t, s: word.s, e: word.e, stress: word.ipa?.includes("ˈ") ?? false, weak: word.weak ?? false, linkNext: word.linkNext ?? false, ...(word.ipa !== undefined ? { ipa: word.ipa } : {}) });
    }
    if (endMs > startMs) segments.push({ id, speaker, speakerLabel: speakers.find(s => s.id === speaker)?.name ?? `Người nói ${speaker}`, startMs, endMs, text, vi: vi ?? null, words: parsed });
  }
  return segments.length ? { segments: segments.sort((a, b) => a.startMs - b.startMs), annotated } : null;
}

export function extractShadowPassages(payload: unknown): string[][] | null {
  if (!payload || typeof payload !== "object" || !("shadowPassages" in payload)) return null;
  const raw = (payload as { shadowPassages?: unknown }).shadowPassages;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const result: string[][] = [];
  for (const group of raw) {
    if (!Array.isArray(group) || group.length === 0) return null;
    const ids: string[] = [];
    for (const item of group) {
      if (typeof item !== "string" || !item) return null;
      ids.push(item);
    }
    result.push(ids);
  }
  return result;
}
