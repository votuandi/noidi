export type VocabCard = { term: string; ipa: string; vi: string; segmentId: string; startMs: number | null; endMs: number | null };

export function vocabFromPayload(payload: unknown): VocabCard[] {
  if (!payload || typeof payload !== "object" || !("vocab" in payload) || !Array.isArray(payload.vocab)) return [];
  return payload.vocab.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const v = item as Record<string, unknown>;
    if (![v.term, v.ipa, v.vi, v.segmentId].every(x => typeof x === "string" && x.trim().length > 0) || (v.term as string).length > 60 || !Number.isSafeInteger(v.startMs) || !Number.isSafeInteger(v.endMs) || (v.startMs as number) < 0 || (v.endMs as number) <= (v.startMs as number)) return [];
    return [{ term: v.term as string, ipa: v.ipa as string, vi: v.vi as string, segmentId: v.segmentId as string, startMs: v.startMs as number, endMs: v.endMs as number }];
  });
}
export function sortCards(cards: VocabCard[], segmentIds: string[]): VocabCard[] {
  const position = (id: string) => { const i = segmentIds.indexOf(id); return i < 0 ? Infinity : i; };
  return [...cards].sort((a, b) => {
    const timedA = a.startMs !== null && a.endMs !== null, timedB = b.startMs !== null && b.endMs !== null;
    if (timedA !== timedB) return timedA ? -1 : 1;
    if (timedA && timedB && a.startMs !== b.startMs) return a.startMs! - b.startMs!;
    const pa = position(a.segmentId), pb = position(b.segmentId);
    return pa === pb ? 0 : pa - pb;
  });
}
export const PAD_MS = 150;
export function clipRange(range: { startMs: number; endMs: number }, durationMs: number, padMs = PAD_MS): { startMs: number; endMs: number } {
  return { startMs: Math.max(0, range.startMs - padMs), endMs: Math.min(durationMs, range.endMs + padMs) };
}
export const REDUCTIONS: readonly { words: readonly string[]; hint: string }[] = [
  { words: ["want", "to"], hint: "wanna" }, { words: ["going", "to"], hint: "gonna" },
  { words: ["got", "to"], hint: "gotta" }, { words: ["have", "to"], hint: "hafta" },
  { words: ["has", "to"], hint: "hasta" }, { words: ["kind", "of"], hint: "kinda" },
  { words: ["sort", "of"], hint: "sorta" }, { words: ["out", "of"], hint: "outta" },
  { words: ["a", "lot", "of"], hint: "a lotta" }, { words: ["let", "me"], hint: "lemme" },
  { words: ["give", "me"], hint: "gimme" }, { words: ["don't", "know"], hint: "dunno" },
  { words: ["got", "you"], hint: "gotcha" }, { words: ["did", "you"], hint: "didja" },
  { words: ["don't", "you"], hint: "doncha" }, { words: ["would", "you"], hint: "wouldja" },
  { words: ["could", "you"], hint: "couldja" },
];
export type SoundHint = { from: number; to: number; text: string; hint: string; kind: "reduction" | "linking" };
const clean = (text: string) => text.replaceAll("’", "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const normalize = (text: string) => clean(text).toLowerCase();
const reductions = [...REDUCTIONS].sort((a, b) => b.words.length - a.words.length);
export function soundHints(words: readonly { t: string; linkNext: boolean }[]): SoundHint[] {
  const hints: SoundHint[] = [], occupied = new Set<number>();
  const text = (from: number, to: number) => words.slice(from, to + 1).map(w => clean(w.t)).join(" ");
  for (let i = 0; i < words.length; i++) {
    const reduction = reductions.find(r => r.words.every((w, j) => normalize(words[i + j]?.t ?? "") === w));
    if (!reduction) continue;
    const to = i + reduction.words.length - 1;
    hints.push({ from: i, to, text: text(i, to), hint: reduction.hint, kind: "reduction" });
    for (let j = i; j <= to; j++) occupied.add(j);
    i = to;
  }
  for (let i = 0; i < words.length - 1; i++) {
    if (!words[i].linkNext) continue;
    const from = i;
    while (i < words.length - 1 && words[i].linkNext) i++;
    const to = i;
    if (Array.from({ length: to - from + 1 }, (_, j) => from + j).some(j => occupied.has(j))) continue;
    hints.push({ from, to, text: text(from, to), hint: words.slice(from, to + 1).map(w => clean(w.t)).join("‿"), kind: "linking" });
  }
  return hints.sort((a, b) => a.from - b.from);
}
export function termSpan(term: string, words: readonly { t: string; s: number }[], startMs: number | null): { from: number; to: number } | null {
  const parts = term.trim().split(/\s+/).map(normalize);
  if (!parts.length || parts.some(p => !p)) return null;
  let best: { from: number; to: number } | null = null;
  for (let i = 0; i <= words.length - parts.length; i++) {
    if (!parts.every((p, j) => p === normalize(words[i + j].t))) continue;
    if (!best || (startMs !== null && Math.abs(words[i].s - startMs) < Math.abs(words[best.from].s - startMs))) best = { from: i, to: i + parts.length - 1 };
  }
  return best;
}
export function cardHint(span: { from: number; to: number } | null, hints: SoundHint[]): string | null {
  if (!span) return null;
  return hints.filter(h => h.from >= span.from && h.to <= span.to).map(h => h.hint).join(" · ") || null;
}
