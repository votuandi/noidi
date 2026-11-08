export type PlayerSegment = { id: string; speakerLabel: string; startMs: number; endMs: number };
export type PlayerLesson = { slug: string; title: string; audioUrl: string; durationMs: number; segments: PlayerSegment[] };
export const SPEEDS = [0.5, 0.75, 0.9, 1, 1.1, 1.25] as const;
export type Speed = typeof SPEEDS[number];
export function nextSpeed(speed: Speed): Speed { return SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; }
export function parseSpeed(raw: string | null): Speed { const value = Number(raw); return SPEEDS.includes(value as Speed) ? value as Speed : 1; }
export function segmentIndexAt(segments: PlayerSegment[], ms: number): number {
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
export function loopRange(loop: Loop, segments: PlayerSegment[], current: number): { startMs: number; endMs: number } | null {
  const a = loop.kind === "sentence" ? current : loop.kind === "ab" ? loop.a : -1;
  const b = loop.kind === "ab" ? loop.b : a;
  return segments[a] && segments[b] ? { startMs: segments[a].startMs, endMs: segments[b].endMs } : null;
}
export type KeyAction = "toggle" | "prev" | "next" | "repeat" | "speed" | null;
export function keyAction(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: { tagName?: string; isContentEditable?: boolean; type?: string } | null }): KeyAction {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName?.toUpperCase() ?? "")) return null;
  switch (e.key) { case " ": return "toggle"; case "ArrowLeft": return "prev"; case "ArrowRight": return "next"; case "r": case "R": return "repeat"; case "s": case "S": return "speed"; default: return null; }
}
export function segmentsFromPayload(payload: unknown): PlayerSegment[] | null {
  if (!payload || typeof payload !== "object" || !("segments" in payload) || !Array.isArray(payload.segments)) return null;
  const segments: PlayerSegment[] = [];
  for (const value of payload.segments) {
    if (!value || typeof value !== "object") return null;
    const { id, speaker, startMs, endMs } = value;
    if (typeof id !== "string" || typeof speaker !== "string" || !/^[A-Z]$/.test(speaker) || !Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs < 0 || endMs < 0) return null;
    if (endMs > startMs) segments.push({ id, speakerLabel: `Người nói ${speaker}`, startMs, endMs });
  }
  return segments.length ? segments.sort((a, b) => a.startMs - b.startMs) : null;
}
