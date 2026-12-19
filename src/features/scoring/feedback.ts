import type {
  CefrLevel,
  LevelThreshold,
  SpeechColorThresholds,
  ThresholdLevelKey,
} from "../../lib/scoring/thresholds";
import type { WordScore } from "../../lib/scoring/types";
import type { PlayerWord } from "../player/controls";

export type ReferenceWordLike = PlayerWord & { ipa?: string };

export const CLIENT_THRESHOLD_LEVEL_KEYS = ["default", "A2", "B1", "B2"] as const;

export const CLIENT_DEFAULT_SPEECH_THRESHOLDS: SpeechColorThresholds = {
  default: { good: 80, warn: 60 },
  A2: { good: 70, warn: 50 },
  B1: { good: 80, warn: 60 },
  B2: { good: 80, warn: 60 },
};

export function resolveClientThresholds(
  thresholds: SpeechColorThresholds | null | undefined,
  level: CefrLevel | null | undefined,
): { levelKey: ThresholdLevelKey; threshold: LevelThreshold } {
  const source = thresholds ?? CLIENT_DEFAULT_SPEECH_THRESHOLDS;
  if (level === "A2" || level === "B1" || level === "B2") {
    return {
      levelKey: level,
      threshold: source[level] ?? CLIENT_DEFAULT_SPEECH_THRESHOLDS[level],
    };
  }
  return {
    levelKey: "default",
    threshold: source.default ?? CLIENT_DEFAULT_SPEECH_THRESHOLDS.default,
  };
}

export type WordVisualStatus = "good" | "warn" | "bad" | "omission" | "insertion";
export type PhonemeVisualStatus = "good" | "warn" | "bad";
export type PriorityErrorKind =
  | "omission"
  | "missing_final_sound"
  | "mispronounced_phoneme"
  | "word_stress";

export interface PriorityErrorItem {
  kind: PriorityErrorKind;
  wordIndex: number;
  word: string;
  phoneme: string | null;
  score: number | null;
  message: string;
}

export interface ScoreDeltaInfo {
  delta: number;
  direction: "up" | "down" | "same";
  label: string;
}

const CONSONANT_PHONEMES = new Set([
  "p",
  "b",
  "t",
  "d",
  "k",
  "g",
  "ɡ",
  "f",
  "v",
  "θ",
  "ð",
  "s",
  "z",
  "ʃ",
  "ʒ",
  "h",
  "tʃ",
  "dʒ",
  "ʧ",
  "ʤ",
  "m",
  "n",
  "ŋ",
  "l",
  "r",
  "w",
  "j",
  "ɹ",
  "ɾ",
  "ʔ",
]);

const VOWEL_CHARS = new Set([
  "i",
  "ɪ",
  "e",
  "ɛ",
  "æ",
  "ɑ",
  "ɒ",
  "ɔ",
  "o",
  "ʊ",
  "u",
  "ʌ",
  "ə",
  "ɝ",
  "ɚ",
  "ɜ",
  "a",
]);

function cleanPhonemeSymbol(phoneme: string): string {
  return phoneme.replace(/[/ːˈˌ\s]/g, "").trim();
}

export function isConsonantPhoneme(phoneme: string): boolean {
  const cleaned = cleanPhonemeSymbol(phoneme);
  if (!cleaned) return false;
  if (CONSONANT_PHONEMES.has(cleaned)) return true;
  const firstChar = cleaned[0];
  if (firstChar && VOWEL_CHARS.has(firstChar)) return false;
  return CONSONANT_PHONEMES.has(firstChar ?? "");
}

function isVowelPhoneme(phoneme: string): boolean {
  const cleaned = cleanPhonemeSymbol(phoneme);
  if (!cleaned) return false;
  const firstChar = cleaned[0];
  return Boolean(firstChar && VOWEL_CHARS.has(firstChar));
}

export function classifyWordByThreshold(
  word: WordScore,
  threshold: LevelThreshold,
): WordVisualStatus {
  if (word.errorType === "omission") return "omission";
  if (word.errorType === "insertion") return "insertion";
  if (word.score !== null && word.score >= threshold.good) return "good";
  if (word.score !== null && word.score >= threshold.warn) return "warn";
  return "bad";
}

export function classifyPhonemeByThreshold(
  score: number | null,
  threshold: LevelThreshold,
): PhonemeVisualStatus {
  if (score !== null && score >= threshold.good) return "good";
  if (score !== null && score >= threshold.warn) return "warn";
  return "bad";
}

const PRIORITY_RANK: Record<PriorityErrorKind, number> = {
  omission: 1,
  missing_final_sound: 2,
  mispronounced_phoneme: 3,
  word_stress: 4,
};

function hasMultipleSyllables(
  word: WordScore,
  referenceWord: ReferenceWordLike | null,
): boolean {
  const refIpa = referenceWord?.ipa ?? "";
  if (refIpa.includes("ˈ")) {
    // Kiểm tra thêm có ít nhất 2 nguyên âm hoặc dấu chấm tách âm tiết/trọng âm phụ
    let vowelCount = 0;
    for (const p of word.phonemes) {
      if (isVowelPhoneme(p.phoneme)) vowelCount += 1;
    }
    if (vowelCount >= 2 || word.phonemes.length === 0) return true;
  }

  let vowelCount = 0;
  for (const p of word.phonemes) {
    if (isVowelPhoneme(p.phoneme)) vowelCount += 1;
  }
  return vowelCount >= 2;
}

export function selectPriorityErrors(
  words: readonly WordScore[],
  threshold: LevelThreshold,
  referenceWords?: readonly (ReferenceWordLike | null)[],
): PriorityErrorItem[] {
  const candidates: PriorityErrorItem[] = [];

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (!word || word.errorType === "insertion") continue;

    // 1. Thiếu từ (omission)
    if (word.errorType === "omission") {
      candidates.push({
        kind: "omission",
        wordIndex: i,
        word: word.word,
        phoneme: null,
        score: word.score,
        message: `Bỏ sót từ "${word.word}"`,
      });
      continue;
    }

    // 2. Thiếu âm cuối (phụ âm cuối < threshold.warn)
    const lastPhoneme =
      word.phonemes.length >= 2 ? word.phonemes[word.phonemes.length - 1] : null;
    if (
      lastPhoneme &&
      isConsonantPhoneme(lastPhoneme.phoneme) &&
      lastPhoneme.score !== null &&
      lastPhoneme.score < threshold.warn
    ) {
      const symbol = cleanPhonemeSymbol(lastPhoneme.phoneme) || lastPhoneme.phoneme;
      candidates.push({
        kind: "missing_final_sound",
        wordIndex: i,
        word: word.word,
        phoneme: symbol,
        score: lastPhoneme.score,
        message: `Âm /${symbol}/ cuối từ "${word.word}" chưa rõ`,
      });
      continue;
    }

    // 3. Sai âm (từ < threshold.good và có âm vị < threshold.warn)
    if (word.score !== null && word.score < threshold.good) {
      let lowestPhoneme: { symbol: string; score: number } | null = null;
      for (const p of word.phonemes) {
        if (p.score !== null && p.score < threshold.warn) {
          if (!lowestPhoneme || p.score < lowestPhoneme.score) {
            lowestPhoneme = {
              symbol: cleanPhonemeSymbol(p.phoneme) || p.phoneme,
              score: p.score,
            };
          }
        }
      }

      if (lowestPhoneme) {
        candidates.push({
          kind: "mispronounced_phoneme",
          wordIndex: i,
          word: word.word,
          phoneme: lowestPhoneme.symbol,
          score: lowestPhoneme.score,
          message: `Âm /${lowestPhoneme.symbol}/ trong từ "${word.word}" phát âm chưa chuẩn`,
        });
        continue;
      }

      // 4. Trọng âm (từ nhiều âm tiết < threshold.good, không rơi vào nhóm 1-3)
      const refWord = referenceWords?.[i] ?? null;
      if (hasMultipleSyllables(word, refWord)) {
        candidates.push({
          kind: "word_stress",
          wordIndex: i,
          word: word.word,
          phoneme: null,
          score: word.score,
          message: `Chú ý trọng âm của từ "${word.word}"`,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.kind] - PRIORITY_RANK[b.kind];
    if (rankDiff !== 0) return rankDiff;
    const scoreA = a.score ?? -1;
    const scoreB = b.score ?? -1;
    if (scoreA !== scoreB) return scoreA - scoreB;
    return a.wordIndex - b.wordIndex;
  });

  const seenWords = new Set<number>();
  const topTwo: PriorityErrorItem[] = [];
  for (const item of candidates) {
    if (seenWords.has(item.wordIndex)) continue;
    seenWords.add(item.wordIndex);
    topTwo.push(item);
    if (topTwo.length === 2) break;
  }

  return topTwo;
}

export function formatScoreDelta(
  currentScore: number,
  previousScore: number | null | undefined,
): ScoreDeltaInfo | null {
  if (previousScore === null || previousScore === undefined || !Number.isFinite(previousScore)) {
    return null;
  }
  const delta = Math.round(currentScore) - Math.round(previousScore);
  if (delta > 0) {
    return { delta, direction: "up", label: `+${delta} so với lần trước` };
  }
  if (delta < 0) {
    return { delta, direction: "down", label: `${delta} so với lần trước` };
  }
  return { delta: 0, direction: "same", label: "Bằng lần trước" };
}

function normalizeWordToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "")
    .trim();
}

export function matchReferenceWords(
  words: readonly WordScore[],
  referenceWords: readonly ReferenceWordLike[],
): Array<ReferenceWordLike | null> {
  if (!referenceWords.length) {
    return words.map(() => null);
  }

  const matched: Array<ReferenceWordLike | null> = [];
  let refIdx = 0;

  for (const word of words) {
    if (word.errorType === "insertion") {
      matched.push(null);
      continue;
    }

    const token = normalizeWordToken(word.word);
    let foundIdx = -1;
    const maxLookahead = Math.min(referenceWords.length, refIdx + 4);
    for (let j = refIdx; j < maxLookahead; j += 1) {
      if (normalizeWordToken(referenceWords[j].t) === token) {
        foundIdx = j;
        break;
      }
    }

    if (foundIdx >= 0) {
      matched.push(referenceWords[foundIdx]);
      refIdx = foundIdx + 1;
    } else if (refIdx < referenceWords.length) {
      matched.push(referenceWords[refIdx]);
      refIdx += 1;
    } else {
      matched.push(null);
    }
  }

  return matched;
}

export function formatWordIpa(
  word: WordScore,
  referenceWord: ReferenceWordLike | null,
): string | null {
  const refIpa = referenceWord?.ipa?.trim();
  if (refIpa) {
    return refIpa.startsWith("/") && refIpa.endsWith("/") ? refIpa : `/${refIpa}/`;
  }
  if (word.phonemes.length > 0) {
    const joined = word.phonemes
      .map((p) => cleanPhonemeSymbol(p.phoneme))
      .filter(Boolean)
      .join("");
    if (joined) return `/${joined}/`;
  }
  return null;
}
