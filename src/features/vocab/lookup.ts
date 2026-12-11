import { segmentsFromPayload } from "../player/controls";
import { vocabFromPayload } from "./cards";

export type MeaningSource = "approved" | "auto_dict" | "auto_ai";

export type ResolvedSelection = {
  segmentId: string;
  fromWord: number;
  toWord: number;
  term: string;
  termKey: string;
  isPhrase: boolean;
  wordStartMs: number;
  wordEndMs: number;
  sentenceStartMs: number;
  sentenceEndMs: number;
  contextText: string;
  payloadIpa: string | null;
  approved: { ipa: string; meaningVi: string } | null;
};

const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function cleanToken(token: string): string {
  return token.replaceAll("’", "'").replace(EDGE_PUNCTUATION, "");
}

export function normalizeTermKey(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map(cleanToken)
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function extractPayloadIpa(payload: unknown, segmentId: string, fromWord: number, toWord: number): string | null {
  if (!payload || typeof payload !== "object" || !("segments" in payload) || !Array.isArray(payload.segments)) {
    return null;
  }
  const rawSeg = payload.segments.find(
    (s): s is { id: string; words: unknown[] } =>
      Boolean(s) && typeof s === "object" && (s as { id?: unknown }).id === segmentId && Array.isArray((s as { words?: unknown }).words),
  );
  if (!rawSeg) return null;
  const slice = rawSeg.words.slice(fromWord, toWord + 1);
  if (slice.length !== toWord - fromWord + 1) return null;
  const parts: string[] = [];
  for (const w of slice) {
    if (!w || typeof w !== "object") return null;
    const rawIpa = (w as { ipa?: unknown }).ipa;
    if (typeof rawIpa !== "string") return null;
    const trimmed = rawIpa.trim().replace(/^\/+|\/+$/g, "").trim();
    if (!trimmed) return null;
    parts.push(trimmed);
  }
  const joined = `/${parts.join(" ")}/`;
  return joined.length <= 120 ? joined : null;
}

export function resolveTranscriptSelection(
  payload: unknown,
  segmentId: string,
  fromWord: number,
  toWord: number,
): ResolvedSelection | null {
  if (!Number.isSafeInteger(fromWord) || !Number.isSafeInteger(toWord) || fromWord < 0 || fromWord > toWord) {
    return null;
  }
  const parsed = segmentsFromPayload(payload);
  if (!parsed) return null;
  const segment = parsed.segments.find((s) => s.id === segmentId);
  if (!segment || toWord >= segment.words.length) return null;

  const tokens = segment.words
    .slice(fromWord, toWord + 1)
    .map((w) => cleanToken(w.t))
    .filter(Boolean);
  const term = tokens.join(" ");
  const termKey = term.toLowerCase();
  if (!term || term.length > 60 || !termKey || termKey.length > 60) {
    return null;
  }

  const wordStartMs = segment.words[fromWord].s;
  const rawEndMs = segment.words[toWord].e;
  const wordEndMs = rawEndMs > wordStartMs ? rawEndMs : segment.endMs > wordStartMs ? segment.endMs : -1;
  if (wordEndMs <= wordStartMs) return null;

  const cards = vocabFromPayload(payload).filter(
    (card) => card.segmentId === segmentId && normalizeTermKey(card.term) === termKey,
  );
  let bestCard = cards[0] ?? null;
  for (const card of cards.slice(1)) {
    const bestDist = Math.abs((bestCard.startMs ?? wordStartMs) - wordStartMs);
    const curDist = Math.abs((card.startMs ?? wordStartMs) - wordStartMs);
    if (curDist < bestDist) bestCard = card;
  }

  return {
    segmentId,
    fromWord,
    toWord,
    term,
    termKey,
    isPhrase: toWord > fromWord || termKey.includes(" "),
    wordStartMs,
    wordEndMs,
    sentenceStartMs: segment.startMs,
    sentenceEndMs: segment.endMs,
    contextText: segment.text.trim().slice(0, 500),
    payloadIpa: extractPayloadIpa(payload, segmentId, fromWord, toWord),
    approved: bestCard ? { ipa: bestCard.ipa, meaningVi: bestCard.vi } : null,
  };
}

export function lookupNetworkEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NOIDI_LOOKUP_ENABLED === "1" && Boolean(env.OPENAI_API_KEY?.trim());
}

export function lookupFakeEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NOIDI_LOOKUP_FAKE === "1";
}
