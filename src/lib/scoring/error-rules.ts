import { normalizePhonemeToIpa } from "./phonemes";
import type { LevelThreshold } from "./thresholds";
import type { AssessmentResult, WordScore } from "./types";

export const MATCH_POSITIONS = ["initial", "medial", "final", "any"] as const;
export type MatchPosition = (typeof MATCH_POSITIONS)[number];

export const MATCH_ERROR_TYPES = [
  "missing_sound",
  "mispronunciation",
  "cluster_reduction",
  "word_stress",
  "any",
] as const;
export type MatchErrorType = (typeof MATCH_ERROR_TYPES)[number];

export const ERROR_RULE_STATUSES = ["draft", "approved"] as const;
export type ErrorRuleStatus = (typeof ERROR_RULE_STATUSES)[number];

export const COMMON_VN_PHONEMES = [
  "s",
  "z",
  "t",
  "d",
  "k",
  "v",
  "l",
  "θ",
  "ð",
  "ʃ",
  "ʒ",
  "tʃ",
  "dʒ",
  "ɹ",
  "i",
  "ɪ",
  "u",
  "ʊ",
  "æ",
  "ɛ",
  "*",
] as const;

export interface ErrorRuleMatch {
  phonemes: string[];
  position: MatchPosition;
  errorType: MatchErrorType;
  maxScore: number;
  inCluster?: boolean;
}

export interface ErrorRuleMinimalPair {
  wordA: string;
  ipaA?: string;
  wordB: string;
  ipaB?: string;
  audioPathA: string | null;
  audioPathB: string | null;
}

export interface ErrorRuleDrill {
  id: string;
  text: string;
  targetWord?: string;
  audioPath: string | null;
}

export interface VnErrorRuleRecord {
  id: string;
  slug: string;
  status: ErrorRuleStatus;
  priority: number;
  match: ErrorRuleMatch;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: ErrorRuleMinimalPair[];
  drills: ErrorRuleDrill[];
  matches7d: number;
  approvedAt: string | null;
  approvedByEmail: string | null;
  updatedAt: string;
}

export interface ErrorRuleDraftInput {
  id?: string;
  slug: string;
  priority?: number;
  match: unknown;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: ErrorRuleMinimalPair[];
  drills: ErrorRuleDrill[];
}

export interface ValidatedErrorRuleInput {
  slug: string;
  priority: number;
  match: ErrorRuleMatch;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: ErrorRuleMinimalPair[];
  drills: ErrorRuleDrill[];
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

export interface RuleOverlapWarning {
  ruleId: string;
  titleVi: string;
  status: ErrorRuleStatus;
  sharedPhonemes: string[];
  reason: string;
}

export interface MatchedWordEvidence {
  wordIndex: number;
  word: string;
  phoneme: string | null;
  score: number | null;
  position: MatchPosition;
}

export interface MatchedErrorRule {
  rule: VnErrorRuleRecord;
  evidence: MatchedWordEvidence[];
  lowestScore: number;
}

export interface SampleAssessmentPreset {
  id: string;
  label: string;
  description: string;
  assessment: AssessmentResult;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
  "ᵻ",
]);

const IPA_ALIASES: Record<string, string> = {
  g: "ɡ",
  r: "ɹ",
  ʧ: "tʃ",
  ʤ: "dʒ",
};

export function normalizeRulePhoneme(symbol: string): string {
  const cleaned = symbol
    .trim()
    .replace(/^[/[]+|[/\]]+$/g, "")
    .replace(/[ːˈˌ]/g, "")
    .trim();
  if (!cleaned) return "";
  if (cleaned === "*") return "*";

  const ipa = normalizePhonemeToIpa(cleaned);
  return IPA_ALIASES[ipa] ?? ipa;
}

export function isConsonantIpa(symbol: string): boolean {
  const normalized = normalizeRulePhoneme(symbol);
  if (!normalized || normalized === "*") return false;
  return CONSONANT_PHONEMES.has(normalized);
}

export function isVowelIpa(symbol: string): boolean {
  const normalized = normalizeRulePhoneme(symbol);
  if (!normalized || normalized === "*") return false;
  return [...normalized].some((char) => VOWEL_CHARS.has(char));
}

function isMatchPosition(value: unknown): value is MatchPosition {
  return typeof value === "string" && (MATCH_POSITIONS as readonly string[]).includes(value);
}

function isMatchErrorType(value: unknown): value is MatchErrorType {
  return typeof value === "string" && (MATCH_ERROR_TYPES as readonly string[]).includes(value);
}

export function normalizeMatchCondition(
  raw: unknown,
): { ok: true; value: ErrorRuleMatch } | { ok: false; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Điều kiện khớp phải là đối tượng JSON hợp lệ." };
  }

  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.phonemes) || record.phonemes.length === 0) {
    return { ok: false, message: "Cần chọn ít nhất 1 âm vị IPA trong điều kiện khớp." };
  }

  if (record.phonemes.length > 12) {
    return { ok: false, message: "Tối đa 12 âm vị trong một điều kiện khớp." };
  }

  const phonemes: string[] = [];
  const seen = new Set<string>();
  for (const item of record.phonemes) {
    if (typeof item !== "string") {
      return { ok: false, message: "Mỗi âm vị phải là chuỗi ký hiệu IPA." };
    }
    const normalized = normalizeRulePhoneme(item);
    if (!normalized || normalized.length > 8) {
      return { ok: false, message: `Âm vị "${item}" không hợp lệ.` };
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      phonemes.push(normalized);
    }
  }

  if (!isMatchPosition(record.position)) {
    return { ok: false, message: "Vị trí âm không hợp lệ (initial, medial, final, any)." };
  }

  if (!isMatchErrorType(record.errorType)) {
    return {
      ok: false,
      message:
        "Loại lỗi không hợp lệ (missing_sound, mispronunciation, cluster_reduction, word_stress, any).",
    };
  }

  const rawMaxScore = record.maxScore === undefined ? 60 : record.maxScore;
  if (
    typeof rawMaxScore !== "number" ||
    !Number.isInteger(rawMaxScore) ||
    rawMaxScore < 1 ||
    rawMaxScore > 99
  ) {
    return { ok: false, message: "Ngưỡng điểm khớp phải là số nguyên từ 1 đến 99." };
  }

  if (record.inCluster !== undefined && typeof record.inCluster !== "boolean") {
    return { ok: false, message: "Cờ cụm phụ âm (inCluster) phải là true hoặc false." };
  }

  const value: ErrorRuleMatch = {
    phonemes,
    position: record.position,
    errorType: record.errorType,
    maxScore: rawMaxScore,
  };

  if (record.inCluster === true) {
    value.inCluster = true;
  }

  return { ok: true, value };
}

export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const parts = trimmed
    .split(/[.!?]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return Math.max(1, parts.length);
}

export function slugifyRuleTitle(input: string): string {
  const ascii = input
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return ascii;
}

const ERROR_RULE_AUDIO_PATH_REGEX =
  /^error-rules\/[a-z0-9-]+\/[a-z0-9_-]+(?:-[0-9a-f]{10})?\.mp3$/;

export function isValidErrorRuleAudioPath(audioPath: string): boolean {
  if (!audioPath || audioPath.length > 200 || audioPath.includes("..")) return false;
  return ERROR_RULE_AUDIO_PATH_REGEX.test(audioPath);
}

export function validateErrorRuleInput(
  input: ErrorRuleDraftInput,
): ValidationResult<ValidatedErrorRuleInput> {
  const fieldErrors: Record<string, string> = {};

  const slug = input.slug?.trim().toLowerCase() ?? "";
  if (!slug || slug.length > 80 || !SLUG_REGEX.test(slug)) {
    fieldErrors.slug = "Slug chỉ gồm chữ thường a-z, số và dấu gạch ngang (tối đa 80 ký tự).";
  }

  const titleVi = input.titleVi?.trim() ?? "";
  if (titleVi.length < 3 || titleVi.length > 120) {
    fieldErrors.titleVi = "Tên lỗi cần dài từ 3 đến 120 ký tự.";
  }

  const explainVi = input.explainVi?.trim() ?? "";
  if (explainVi.length < 10 || explainVi.length > 320) {
    fieldErrors.explainVi = "Giải thích ngắn cần dài từ 10 đến 320 ký tự.";
  } else if (countSentences(explainVi) > 2) {
    fieldErrors.explainVi = "Giải thích ngắn chỉ được tối đa 2 câu.";
  }

  const tipVi = input.tipVi?.trim() ?? "";
  if (tipVi.length < 10 || tipVi.length > 500) {
    fieldErrors.tipVi = "Mẹo đặt lưỡi / môi cần dài từ 10 đến 500 ký tự.";
  }

  const priority = input.priority === undefined ? 100 : input.priority;
  if (
    typeof priority !== "number" ||
    !Number.isInteger(priority) ||
    priority < 1 ||
    priority > 1000
  ) {
    fieldErrors.priority = "Độ ưu tiên phải là số nguyên từ 1 đến 1000.";
  }

  const matchResult = normalizeMatchCondition(input.match);
  if (!matchResult.ok) {
    fieldErrors.match = matchResult.message;
  }

  const pairsRaw = Array.isArray(input.minimalPairs) ? input.minimalPairs : [];
  const minimalPairs: ErrorRuleMinimalPair[] = [];
  if (pairsRaw.length < 1 || pairsRaw.length > 10) {
    fieldErrors.minimalPairs = "Cần ít nhất 1 cặp từ tối thiểu (tối đa 10 cặp).";
  } else {
    for (let i = 0; i < pairsRaw.length; i += 1) {
      const pair = pairsRaw[i];
      const wordA = pair?.wordA?.trim() ?? "";
      const wordB = pair?.wordB?.trim() ?? "";
      if (!wordA || !wordB || wordA.length > 60 || wordB.length > 60) {
        fieldErrors.minimalPairs = `Cặp từ #${i + 1}: cần nhập đầy đủ cả hai từ (tối đa 60 ký tự).`;
        break;
      }
      if (wordA.toLowerCase() === wordB.toLowerCase()) {
        fieldErrors.minimalPairs = `Cặp từ #${i + 1}: hai từ phải khác nhau để người học phân biệt.`;
        break;
      }
      const ipaA = pair.ipaA?.trim() || undefined;
      const ipaB = pair.ipaB?.trim() || undefined;
      const audioPathA = pair.audioPathA?.trim() || null;
      const audioPathB = pair.audioPathB?.trim() || null;
      if (
        (audioPathA && !isValidErrorRuleAudioPath(audioPathA)) ||
        (audioPathB && !isValidErrorRuleAudioPath(audioPathB))
      ) {
        fieldErrors.minimalPairs = `Cặp từ #${i + 1}: đường dẫn audio không hợp lệ.`;
        break;
      }
      minimalPairs.push({
        wordA,
        ...(ipaA ? { ipaA } : {}),
        wordB,
        ...(ipaB ? { ipaB } : {}),
        audioPathA,
        audioPathB,
      });
    }
  }

  const drillsRaw = Array.isArray(input.drills) ? input.drills : [];
  const drills: ErrorRuleDrill[] = [];
  if (drillsRaw.length !== 3) {
    fieldErrors.drills = "Mỗi luật cần đúng 3 câu luyện ngắn.";
  } else {
    for (let i = 0; i < drillsRaw.length; i += 1) {
      const drill = drillsRaw[i];
      const text = drill?.text?.trim() ?? "";
      if (text.length < 3 || text.length > 200) {
        fieldErrors.drills = `Câu luyện #${i + 1}: cần dài từ 3 đến 200 ký tự.`;
        break;
      }
      const id = drill?.id?.trim() || `d${i + 1}`;
      const targetWord = drill?.targetWord?.trim() || undefined;
      const audioPath = drill?.audioPath?.trim() || null;
      if (audioPath && !isValidErrorRuleAudioPath(audioPath)) {
        fieldErrors.drills = `Câu luyện #${i + 1}: đường dẫn audio không hợp lệ.`;
        break;
      }
      drills.push({
        id,
        text,
        ...(targetWord ? { targetWord } : {}),
        audioPath,
      });
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError || !matchResult.ok) {
    return {
      ok: false,
      message: firstError ?? "Dữ liệu luật chưa hợp lệ.",
      fieldErrors,
    };
  }

  return {
    ok: true,
    value: {
      slug,
      priority,
      match: matchResult.value,
      titleVi,
      explainVi,
      tipVi,
      minimalPairs,
      drills,
    },
  };
}

function getSharedPhonemes(a: readonly string[], b: readonly string[]): string[] {
  const normA = a.map(normalizeRulePhoneme).filter(Boolean);
  const normB = b.map(normalizeRulePhoneme).filter(Boolean);
  if (normA.includes("*")) return normB;
  if (normB.includes("*")) return normA;
  const setB = new Set(normB);
  return normA.filter((p) => setB.has(p));
}

export function findOverlappingRules(
  candidate: ErrorRuleMatch,
  existing: readonly Pick<VnErrorRuleRecord, "id" | "titleVi" | "status" | "match">[],
  excludeId?: string,
): RuleOverlapWarning[] {
  const normalizedCandidate = normalizeMatchCondition(candidate);
  if (!normalizedCandidate.ok) return [];
  const target = normalizedCandidate.value;

  const warnings: RuleOverlapWarning[] = [];

  for (const rule of existing) {
    if (excludeId && rule.id === excludeId) continue;
    const normalizedRule = normalizeMatchCondition(rule.match);
    if (!normalizedRule.ok) continue;
    const other = normalizedRule.value;

    const sharedPhonemes = getSharedPhonemes(target.phonemes, other.phonemes);
    if (sharedPhonemes.length === 0) continue;

    const positionOverlaps =
      target.position === other.position ||
      target.position === "any" ||
      other.position === "any";
    if (!positionOverlaps) continue;

    const errorTypeOverlaps =
      target.errorType === other.errorType ||
      target.errorType === "any" ||
      other.errorType === "any";
    if (!errorTypeOverlaps) continue;

    if (Boolean(target.inCluster) !== Boolean(other.inCluster)) continue;

    const phonemeLabel = sharedPhonemes.map((p) => (p === "*" ? "*" : `/${p}/`)).join(", ");
    warnings.push({
      ruleId: rule.id,
      titleVi: rule.titleVi,
      status: rule.status,
      sharedPhonemes,
      reason: `Trùng âm vị ${phonemeLabel} (vị trí: ${other.position}, loại: ${other.errorType}).`,
    });
  }

  return warnings;
}

function getPhonemePositions(index: number, total: number): MatchPosition[] {
  if (total <= 1) return ["initial", "final"];
  if (index === 0) return ["initial"];
  if (index === total - 1) return ["final"];
  return ["medial"];
}

function positionMatches(
  rulePos: MatchPosition,
  actualPositions: readonly MatchPosition[],
): boolean {
  if (rulePos === "any") return true;
  return actualPositions.includes(rulePos);
}

function findConsonantClusters(
  normalizedPhonemes: readonly string[],
): Array<{ start: number; end: number; position: MatchPosition }> {
  const clusters: Array<{ start: number; end: number; position: MatchPosition }> = [];
  let i = 0;
  const total = normalizedPhonemes.length;

  while (i < total) {
    if (!isConsonantIpa(normalizedPhonemes[i] ?? "")) {
      i += 1;
      continue;
    }
    const start = i;
    while (i + 1 < total && isConsonantIpa(normalizedPhonemes[i + 1] ?? "")) {
      i += 1;
    }
    const end = i;
    if (end - start + 1 >= 2) {
      let position: MatchPosition = "medial";
      if (start === 0) position = "initial";
      else if (end === total - 1) position = "final";
      clusters.push({ start, end, position });
    }
    i += 1;
  }

  return clusters;
}

function phonemeMatchesRule(phoneme: string, rulePhonemes: readonly string[]): boolean {
  if (rulePhonemes.includes("*")) return true;
  return rulePhonemes.includes(phoneme);
}

function matchWordAgainstRule(
  word: WordScore,
  ruleMatch: ErrorRuleMatch,
  cutoff: number,
): MatchedWordEvidence[] {
  if (!word || typeof word !== "object") return [];
  if (word.errorType === "insertion" || word.errorType === "omission") return [];
  if (!Array.isArray(word.phonemes) || word.phonemes.length === 0) return [];

  const normalized = word.phonemes.map((p) =>
    p && typeof p.phoneme === "string" ? normalizeRulePhoneme(p.phoneme) : "",
  );
  const total = word.phonemes.length;
  const evidences: MatchedWordEvidence[] = [];

  if (ruleMatch.errorType === "word_stress") {
    const vowelScores = word.phonemes
      .map((p, idx) => ({
        phoneme: normalized[idx] ?? "",
        score: p && typeof p.score === "number" && Number.isFinite(p.score) ? p.score : null,
      }))
      .filter((item) => isVowelIpa(item.phoneme) && item.score !== null);

    if (vowelScores.length < 2) return [];
    const wordScore = word.score;
    const minVowel = Math.min(...vowelScores.map((v) => v.score as number));
    const maxVowel = Math.max(...vowelScores.map((v) => v.score as number));
    const hasStressContrast = minVowel < cutoff && maxVowel - minVowel >= 15;
    const hasLowWordScore = wordScore !== null && wordScore < cutoff;

    if (hasLowWordScore && (hasStressContrast || word.errorType === "mispronunciation")) {
      const weakestVowel = vowelScores.reduce((acc, cur) =>
        (cur.score as number) < (acc.score as number) ? cur : acc,
      );
      if (phonemeMatchesRule(weakestVowel.phoneme, ruleMatch.phonemes)) {
        evidences.push({
          wordIndex: word.index,
          word: word.word,
          phoneme: weakestVowel.phoneme,
          score: wordScore ?? weakestVowel.score,
          position: "any",
        });
      }
    }
    return evidences;
  }

  const clusters = findConsonantClusters(normalized);

  if (ruleMatch.errorType === "cluster_reduction") {
    for (const cluster of clusters) {
      if (ruleMatch.position !== "any" && cluster.position !== ruleMatch.position) continue;
      let weakest: { phoneme: string; score: number } | null = null;
      for (let i = cluster.start; i <= cluster.end; i += 1) {
        const ph = normalized[i] ?? "";
        const sc = word.phonemes[i]?.score ?? null;
        if (sc === null || sc >= cutoff) continue;
        if (!phonemeMatchesRule(ph, ruleMatch.phonemes)) continue;
        if (!weakest || sc < weakest.score) {
          weakest = { phoneme: ph, score: sc };
        }
      }
      if (weakest) {
        evidences.push({
          wordIndex: word.index,
          word: word.word,
          phoneme: weakest.phoneme,
          score: weakest.score,
          position: cluster.position,
        });
      }
    }
    return evidences;
  }

  for (let i = 0; i < total; i += 1) {
    const ph = normalized[i] ?? "";
    const sc = word.phonemes[i]?.score ?? null;
    if (!ph || sc === null || sc >= cutoff) continue;
    if (!phonemeMatchesRule(ph, ruleMatch.phonemes)) continue;

    const actualPositions = getPhonemePositions(i, total);
    if (!positionMatches(ruleMatch.position, actualPositions)) continue;

    const inCluster = clusters.some((c) => i >= c.start && i <= c.end);
    if (ruleMatch.inCluster === true && !inCluster) continue;

    evidences.push({
      wordIndex: word.index,
      word: word.word,
      phoneme: ph,
      score: sc,
      position: actualPositions[0] ?? "any",
    });
  }

  return evidences;
}

export function matchErrorRules(
  assessment: Pick<AssessmentResult, "words">,
  rules: readonly VnErrorRuleRecord[],
  options?: { threshold?: LevelThreshold; limit?: number },
): MatchedErrorRule[] {
  const limit = options?.limit ?? 3;
  if (!Array.isArray(assessment.words) || assessment.words.length === 0 || rules.length === 0) {
    return [];
  }

  const orderedRules = [...rules].sort((a, b) => a.priority - b.priority);
  const matched: MatchedErrorRule[] = [];

  for (const rule of orderedRules) {
    const normalizedMatch = normalizeMatchCondition(rule.match);
    if (!normalizedMatch.ok) continue;

    const cutoff = options?.threshold
      ? Math.min(normalizedMatch.value.maxScore, options.threshold.warn)
      : normalizedMatch.value.maxScore;

    const ruleEvidence: MatchedWordEvidence[] = [];
    for (const word of assessment.words) {
      const hits = matchWordAgainstRule(word, normalizedMatch.value, cutoff);
      ruleEvidence.push(...hits);
    }

    if (ruleEvidence.length > 0) {
      const lowestScore = Math.min(
        ...ruleEvidence.map((item) => (item.score === null ? 100 : item.score)),
      );
      matched.push({
        rule,
        evidence: ruleEvidence,
        lowestScore,
      });
    }
  }

  matched.sort((a, b) => {
    if (a.rule.priority !== b.rule.priority) return a.rule.priority - b.rule.priority;
    return a.lowestScore - b.lowestScore;
  });

  return matched.slice(0, Math.max(1, limit));
}

export const SAMPLE_ASSESSMENTS: readonly SampleAssessmentPreset[] = [
  {
    id: "missing-final-s",
    label: 'Thiếu /s/ cuối — "He works on Tuesday"',
    description: 'Từ "works" bị rớt âm cuối /s/ (18 điểm).',
    assessment: {
      provider: "azure",
      referenceText: "He works on Tuesday",
      locale: "en-US",
      overall: 74,
      accuracy: 72,
      fluency: 82,
      completeness: 100,
      prosody: 78,
      latencyMs: 420,
      audioSeconds: 2.1,
      words: [
        {
          index: 0,
          word: "He",
          score: 94,
          errorType: "none",
          startMs: 0,
          endMs: 260,
          phonemes: [
            { phoneme: "h", score: 92 },
            { phoneme: "i", score: 96 },
          ],
        },
        {
          index: 1,
          word: "works",
          score: 52,
          errorType: "mispronunciation",
          startMs: 280,
          endMs: 740,
          phonemes: [
            { phoneme: "w", score: 90 },
            { phoneme: "ɝ", score: 84 },
            { phoneme: "k", score: 66 },
            { phoneme: "s", score: 18 },
          ],
        },
        {
          index: 2,
          word: "on",
          score: 91,
          errorType: "none",
          startMs: 760,
          endMs: 960,
          phonemes: [
            { phoneme: "ɑ", score: 90 },
            { phoneme: "n", score: 92 },
          ],
        },
        {
          index: 3,
          word: "Tuesday",
          score: 88,
          errorType: "none",
          startMs: 980,
          endMs: 1620,
          phonemes: [
            { phoneme: "t", score: 88 },
            { phoneme: "u", score: 90 },
            { phoneme: "z", score: 84 },
            { phoneme: "d", score: 89 },
            { phoneme: "eɪ", score: 90 },
          ],
        },
      ],
    },
  },
  {
    id: "initial-th-think",
    label: 'Sai /θ/ đầu từ — "I think this plan is solid"',
    description: 'Âm /θ/ đầu từ "think" bị đọc gần sang /t/ (32 điểm).',
    assessment: {
      provider: "azure",
      referenceText: "I think this plan is solid",
      locale: "en-US",
      overall: 76,
      accuracy: 74,
      fluency: 80,
      completeness: 100,
      prosody: 77,
      latencyMs: 460,
      audioSeconds: 2.5,
      words: [
        {
          index: 0,
          word: "I",
          score: 96,
          errorType: "none",
          startMs: 0,
          endMs: 200,
          phonemes: [{ phoneme: "aɪ", score: 96 }],
        },
        {
          index: 1,
          word: "think",
          score: 58,
          errorType: "mispronunciation",
          startMs: 220,
          endMs: 620,
          phonemes: [
            { phoneme: "θ", score: 32 },
            { phoneme: "ɪ", score: 82 },
            { phoneme: "ŋ", score: 86 },
            { phoneme: "k", score: 78 },
          ],
        },
        {
          index: 2,
          word: "this",
          score: 84,
          errorType: "none",
          startMs: 640,
          endMs: 920,
          phonemes: [
            { phoneme: "ð", score: 78 },
            { phoneme: "ɪ", score: 88 },
            { phoneme: "s", score: 86 },
          ],
        },
        {
          index: 3,
          word: "plan",
          score: 88,
          errorType: "none",
          startMs: 940,
          endMs: 1320,
          phonemes: [
            { phoneme: "p", score: 88 },
            { phoneme: "l", score: 85 },
            { phoneme: "æ", score: 90 },
            { phoneme: "n", score: 89 },
          ],
        },
        {
          index: 4,
          word: "is",
          score: 91,
          errorType: "none",
          startMs: 1340,
          endMs: 1560,
          phonemes: [
            { phoneme: "ɪ", score: 92 },
            { phoneme: "z", score: 90 },
          ],
        },
        {
          index: 5,
          word: "solid",
          score: 87,
          errorType: "none",
          startMs: 1580,
          endMs: 2100,
          phonemes: [
            { phoneme: "s", score: 88 },
            { phoneme: "ɑ", score: 86 },
            { phoneme: "l", score: 89 },
            { phoneme: "ɪ", score: 87 },
            { phoneme: "d", score: 85 },
          ],
        },
      ],
    },
  },
  {
    id: "final-cluster-fixed",
    label: 'Rút gọn cụm phụ âm cuối — "We fixed the bug"',
    description: 'Cụm /kst/ ở cuối "fixed" rớt âm /s/ và /t/ (26 và 22 điểm).',
    assessment: {
      provider: "azure",
      referenceText: "We fixed the bug",
      locale: "en-US",
      overall: 71,
      accuracy: 69,
      fluency: 79,
      completeness: 100,
      prosody: 75,
      latencyMs: 390,
      audioSeconds: 1.9,
      words: [
        {
          index: 0,
          word: "We",
          score: 95,
          errorType: "none",
          startMs: 0,
          endMs: 220,
          phonemes: [
            { phoneme: "w", score: 94 },
            { phoneme: "i", score: 96 },
          ],
        },
        {
          index: 1,
          word: "fixed",
          score: 48,
          errorType: "mispronunciation",
          startMs: 240,
          endMs: 740,
          phonemes: [
            { phoneme: "f", score: 90 },
            { phoneme: "ɪ", score: 85 },
            { phoneme: "k", score: 74 },
            { phoneme: "s", score: 26 },
            { phoneme: "t", score: 22 },
          ],
        },
        {
          index: 2,
          word: "the",
          score: 89,
          errorType: "none",
          startMs: 760,
          endMs: 960,
          phonemes: [
            { phoneme: "ð", score: 86 },
            { phoneme: "ə", score: 92 },
          ],
        },
        {
          index: 3,
          word: "bug",
          score: 90,
          errorType: "none",
          startMs: 980,
          endMs: 1420,
          phonemes: [
            { phoneme: "b", score: 92 },
            { phoneme: "ʌ", score: 88 },
            { phoneme: "ɡ", score: 90 },
          ],
        },
      ],
    },
  },
  {
    id: "word-stress-confirm",
    label: 'Sai trọng âm từ — "Let\'s confirm the schedule"',
    description: 'Từ "confirm" nhấn sai vào âm tiết đầu thay vì âm tiết hai (54 điểm).',
    assessment: {
      provider: "azure",
      referenceText: "Let's confirm the schedule",
      locale: "en-US",
      overall: 75,
      accuracy: 73,
      fluency: 81,
      completeness: 100,
      prosody: 70,
      latencyMs: 430,
      audioSeconds: 2.3,
      words: [
        {
          index: 0,
          word: "Let's",
          score: 90,
          errorType: "none",
          startMs: 0,
          endMs: 320,
          phonemes: [
            { phoneme: "l", score: 92 },
            { phoneme: "ɛ", score: 90 },
            { phoneme: "t", score: 88 },
            { phoneme: "s", score: 90 },
          ],
        },
        {
          index: 1,
          word: "confirm",
          score: 54,
          errorType: "mispronunciation",
          startMs: 340,
          endMs: 940,
          phonemes: [
            { phoneme: "k", score: 84 },
            { phoneme: "ə", score: 82 },
            { phoneme: "n", score: 80 },
            { phoneme: "f", score: 78 },
            { phoneme: "ɝ", score: 38 },
            { phoneme: "m", score: 74 },
          ],
        },
        {
          index: 2,
          word: "the",
          score: 90,
          errorType: "none",
          startMs: 960,
          endMs: 1120,
          phonemes: [
            { phoneme: "ð", score: 88 },
            { phoneme: "ə", score: 92 },
          ],
        },
        {
          index: 3,
          word: "schedule",
          score: 86,
          errorType: "none",
          startMs: 1140,
          endMs: 1860,
          phonemes: [
            { phoneme: "s", score: 88 },
            { phoneme: "k", score: 86 },
            { phoneme: "ɛ", score: 85 },
            { phoneme: "dʒ", score: 84 },
            { phoneme: "u", score: 88 },
            { phoneme: "l", score: 85 },
          ],
        },
      ],
    },
  },
];
