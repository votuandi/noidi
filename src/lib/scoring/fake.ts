import { normalizePhonemeToIpa } from "./phonemes";
import {
  ScoringError,
  type AssessOptions,
  type AssessmentResult,
  type PhonemeScore,
  type PronunciationAdapter,
  type WordErrorType,
  type WordScore,
} from "./types";
import { getModeAudioLimits, parseWavInfo } from "./wav";

function hashWord(word: string): number {
  let h = 2166136261;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const CHAR_FALLBACK_IPA: Record<string, string> = {
  a: "æ",
  b: "b",
  c: "k",
  d: "d",
  e: "ɛ",
  f: "f",
  g: "ɡ",
  h: "h",
  i: "ɪ",
  j: "dʒ",
  k: "k",
  l: "l",
  m: "m",
  n: "n",
  o: "ɔ",
  p: "p",
  q: "k",
  r: "ɹ",
  s: "s",
  t: "t",
  u: "ʌ",
  v: "v",
  w: "w",
  x: "k",
  y: "j",
  z: "z",
};

function wordToFakeIpa(word: string): string[] {
  const lower = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!lower) return [];

  const result: string[] = [];
  let i = 0;
  while (i < lower.length) {
    const pair = lower.slice(i, i + 2);
    if (pair === "th") {
      result.push(normalizePhonemeToIpa("TH"));
      i += 2;
      continue;
    }
    if (pair === "sh") {
      result.push(normalizePhonemeToIpa("SH"));
      i += 2;
      continue;
    }
    if (pair === "ch") {
      result.push(normalizePhonemeToIpa("CH"));
      i += 2;
      continue;
    }
    if (pair === "ng") {
      result.push(normalizePhonemeToIpa("NG"));
      i += 2;
      continue;
    }
    const ch = lower[i] ?? "";
    const ipa = CHAR_FALLBACK_IPA[ch];
    if (ipa) result.push(ipa);
    i += 1;
  }
  return result.slice(0, 6);
}

async function toUint8Array(audio: ArrayBuffer | Uint8Array | Blob): Promise<Uint8Array> {
  if (audio instanceof Uint8Array) return audio;
  if (audio instanceof ArrayBuffer) return new Uint8Array(audio);
  return new Uint8Array(await audio.arrayBuffer());
}

/**
 * Adapter chấm phát âm giả dùng cho kiểm thử offline / e2e.
 * Chỉ được kích hoạt ở server khi NOIDI_SPEECH_FAKE === "1".
 */
export class FakePronunciationAdapter implements PronunciationAdapter {
  readonly provider = "fake" as const;

  async assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale = "en-US",
    options?: AssessOptions,
  ): Promise<AssessmentResult> {
    if (options?.signal?.aborted) {
      throw new ScoringError("timeout", "Yêu cầu chấm phát âm đã bị hủy.", { status: 504 });
    }

    const startedAt = Date.now();
    const bytes = await toUint8Array(audio);
    const wavInfo = parseWavInfo(bytes, getModeAudioLimits(options?.mode));

    const forceError = referenceText.includes("[[error]]");
    const cleaned = referenceText.replace(/\[\[error\]\]/g, "").trim();
    const tokens = cleaned
      .split(/\s+/)
      .map((w) => w.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, ""))
      .filter(Boolean);

    const stepMs = tokens.length > 0 ? Math.max(120, Math.floor(wavInfo.durationMs / tokens.length)) : 0;

    let markedError = false;
    const words: WordScore[] = tokens.map((word, index) => {
      const lower = word.toLowerCase();
      const shouldFlagError =
        !markedError &&
        ((forceError && index === Math.min(1, tokens.length - 1)) ||
          (lower.length >= 5 && (lower.endsWith("ed") || lower.endsWith("s"))));

      let errorType: WordErrorType = "none";
      let score: number;
      if (shouldFlagError) {
        markedError = true;
        errorType = "mispronunciation";
        score = 52;
      } else {
        score = 82 + (hashWord(lower) % 16); // 82..97 deterministic
      }

      const ipaList = wordToFakeIpa(word);
      const phonemes: PhonemeScore[] = ipaList.map((phoneme, pIndex) => ({
        phoneme,
        score:
          errorType === "mispronunciation" && pIndex === ipaList.length - 1
            ? 38
            : Math.min(99, Math.max(40, score - 2 + ((pIndex * 3) % 6))),
      }));

      const startMs = index * stepMs;
      const endMs = Math.min(wavInfo.durationMs, startMs + stepMs);

      return {
        index,
        word,
        score,
        errorType,
        startMs,
        endMs,
        phonemes,
      };
    });

    const avgWordScore =
      words.length > 0
        ? Math.round(
            (words.reduce((sum, w) => sum + (w.score ?? 0), 0) / words.length) * 10,
          ) / 10
        : 0;
    const accuracy = avgWordScore;
    const fluency = words.length > 0 ? Math.min(96, Math.round((accuracy + 2) * 10) / 10) : 0;
    const completeness = words.length > 0 ? 100 : 0;
    const prosody = words.length > 0 ? Math.max(60, Math.round((accuracy - 3) * 10) / 10) : null;
    const overall =
      words.length > 0
        ? Math.round((accuracy * 0.4 + fluency * 0.25 + completeness * 0.2 + (prosody ?? accuracy) * 0.15) * 10) / 10
        : 0;

    return {
      provider: "fake",
      referenceText: cleaned || referenceText,
      locale,
      overall,
      accuracy,
      fluency,
      completeness,
      prosody,
      words,
      latencyMs: Math.max(1, Date.now() - startedAt),
      audioSeconds: wavInfo.audioSeconds,
    };
  }
}
