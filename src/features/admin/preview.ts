import type { getAudioTab } from "./data";
import type { PlayerSegment } from "../player/controls";

type AudioView = NonNullable<Awaited<ReturnType<typeof getAudioTab>>["audio"]>;
export function choosePreviewSource({ requested, hasLocal, hasDb }: { requested: "db" | null; hasLocal: boolean; hasDb: boolean }): "local" | "db" | null {
  if (requested === "db" && hasDb) return "db";
  if (hasLocal) return "local";
  return hasDb ? "db" : null;
}
export function localSegments(lines: AudioView["lines"], speakers: { id: string; name: string }[]): PlayerSegment[] {
  return lines.filter(line => line.endMs > line.startMs).map(line => ({ id: line.id, speaker: line.speaker, text: line.text, vi: null, words: line.words.map(word => ({ t: word.t, s: word.s, e: word.e, stress: false, weak: false, linkNext: false, ...(word.c !== undefined ? { c: word.c } : {}) })), speakerLabel: speakers.find(speaker => speaker.id === line.speaker)?.name ?? `Người nói ${line.speaker}`, startMs: line.startMs, endMs: line.endMs })).sort((a, b) => a.startMs - b.startMs);
}
