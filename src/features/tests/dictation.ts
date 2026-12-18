import { segmentsFromPayload } from "../player/controls";
import { isValidLessonSlug } from "./mcq";

export type DictationErrorKind =
  | "missing-final-sound"
  | "missing-function-word"
  | "missing-word"
  | "wrong-word"
  | "extra-word";

export const DICTATION_ERROR_KINDS: readonly DictationErrorKind[] = [
  "missing-final-sound",
  "missing-function-word",
  "missing-word",
  "wrong-word",
  "extra-word",
];

export type DictationWordTiming = {
  t: string;
  s: number;
  e: number;
  weak?: boolean;
};

export type DictationSegment = {
  id: string;
  speaker?: string | null;
  text: string;
  startMs: number;
  endMs: number;
  words: readonly DictationWordTiming[];
};

export type DictationPublicItem = {
  id: string;
  segmentId: string;
};

export type DictationDiffToken =
  | { status: "correct"; text: string; refIndex: number }
  | {
      status: "missing" | "wrong" | "extra";
      errorIndex: number;
      kind: DictationErrorKind;
      expected: string | null;
      actual: string | null;
      startMs: number;
      endMs: number;
    };

export type DictationErrorItem = {
  id: string;
  kind: DictationErrorKind;
  expected: string | null;
  actual: string | null;
  refIndex: number | null;
  startMs: number;
  endMs: number;
  explanation: string;
};

export type DictationResultItem = {
  id: string;
  segmentId: string;
  input: string;
  score: number;
  correctCount: number;
  totalRefWords: number;
  totalInputWords: number;
  tokens: DictationDiffToken[];
  errors: DictationErrorItem[];
};

export type DictationGradeResponse = {
  score: number;
  totalSentences: number;
  totalErrors: number;
  byKind: Partial<Record<DictationErrorKind, number>>;
  results: DictationResultItem[];
};

export type DictationAttemptBody = {
  type: "dictation";
  slug: string;
  version: number;
  answers: Record<string, string>;
};

export type StoredDictationAnswers = {
  version: number;
  items: {
    id: string;
    segmentId: string;
    input: string;
    score: number;
    correctCount: number;
    totalRefWords: number;
    totalInputWords: number;
    errors: {
      kind: DictationErrorKind;
      expected: string | null;
      actual: string | null;
      refIndex: number | null;
      startMs: number;
      endMs: number;
    }[];
  }[];
  byKind: Partial<Record<DictationErrorKind, number>>;
};

const DICTATION_ID_RE = /^d[1-9][0-9]*$/;
const ALLOWED_BODY_KEYS = new Set(["type", "slug", "version", "answers"]);
const CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const EDGE_PUNCT_RE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const AUDIO_PAD_MS = 80;
const EXTRA_MIN_MS = 350;
const SUB_FINAL_SOUND_COST = 0.9;
const COST_EPS = 1e-9;

const CONTRACTIONS: Readonly<Record<string, readonly [string, string]>> = {
  "i'm": ["i", "am"],
  "you're": ["you", "are"],
  "we're": ["we", "are"],
  "they're": ["they", "are"],
  "he's": ["he", "is"],
  "she's": ["she", "is"],
  "it's": ["it", "is"],
  "that's": ["that", "is"],
  "there's": ["there", "is"],
  "here's": ["here", "is"],
  "what's": ["what", "is"],
  "who's": ["who", "is"],
  "where's": ["where", "is"],
  "let's": ["let", "us"],
  "i've": ["i", "have"],
  "you've": ["you", "have"],
  "we've": ["we", "have"],
  "they've": ["they", "have"],
  "i'll": ["i", "will"],
  "you'll": ["you", "will"],
  "he'll": ["he", "will"],
  "she'll": ["she", "will"],
  "it'll": ["it", "will"],
  "we'll": ["we", "will"],
  "they'll": ["they", "will"],
  "i'd": ["i", "would"],
  "you'd": ["you", "would"],
  "he'd": ["he", "would"],
  "she'd": ["she", "would"],
  "we'd": ["we", "would"],
  "they'd": ["they", "would"],
  "don't": ["do", "not"],
  "doesn't": ["does", "not"],
  "didn't": ["did", "not"],
  "won't": ["will", "not"],
  "wouldn't": ["would", "not"],
  "can't": ["can", "not"],
  cannot: ["can", "not"],
  "couldn't": ["could", "not"],
  "shouldn't": ["should", "not"],
  "isn't": ["is", "not"],
  "aren't": ["are", "not"],
  "wasn't": ["was", "not"],
  "weren't": ["were", "not"],
  "haven't": ["have", "not"],
  "hasn't": ["has", "not"],
  "hadn't": ["had", "not"],
  "mustn't": ["must", "not"],
};

const FUNCTION_WORDS = new Set([
  "a",
  "an",
  "the",
  "to",
  "of",
  "in",
  "on",
  "at",
  "for",
  "from",
  "with",
  "by",
  "about",
  "into",
  "through",
  "over",
  "under",
  "between",
  "after",
  "before",
  "and",
  "or",
  "but",
  "so",
  "if",
  "that",
  "because",
  "while",
  "as",
  "than",
  "is",
  "am",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "shall",
  "should",
  "can",
  "could",
  "may",
  "might",
  "must",
  "i",
  "you",
  "he",
  "she",
  "it",
  "we",
  "they",
  "me",
  "him",
  "her",
  "us",
  "them",
  "my",
  "your",
  "his",
  "its",
  "our",
  "their",
  "this",
  "these",
  "those",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripEdgePunct(raw: string): string {
  return raw.replace(EDGE_PUNCT_RE, "");
}

export function normalizeDictationToken(raw: string): string {
  return stripEdgePunct(raw.toLowerCase().replace(/[’‘]/g, "'"));
}

export function publicDictationFrom(payload: unknown): DictationPublicItem[] {
  if (!isPlainObject(payload)) return [];
  const tests = payload.tests;
  if (!isPlainObject(tests) || !Array.isArray(tests.dictation)) return [];

  const result: DictationPublicItem[] = [];
  for (const raw of tests.dictation) {
    if (!isPlainObject(raw)) continue;
    const { id, segmentId } = raw;
    if (typeof id !== "string" || !DICTATION_ID_RE.test(id)) continue;
    if (typeof segmentId !== "string" || segmentId.trim().length === 0) continue;
    result.push({ id, segmentId });
  }
  return result;
}

export function dictationSegmentsFrom(payload: unknown): DictationSegment[] {
  const parsed = segmentsFromPayload(payload);
  if (!parsed) return [];
  return parsed.segments.map((seg) => ({
    id: seg.id,
    speaker: seg.speakerLabel,
    text: seg.text,
    startMs: seg.startMs,
    endMs: seg.endMs,
    words: seg.words.map(({ t, s, e, weak }) => ({ t, s, e, weak })),
  }));
}

type RefUnit = {
  norm: string;
  display: string;
  originalDisplay: string;
  refIndex: number;
  s: number;
  e: number;
  weak?: boolean;
  fromContraction: boolean;
};

type HypUnit = {
  norm: string;
  raw: string;
};

type AlignOp =
  | { type: "match"; refIdx: number; hypIdx: number }
  | { type: "sub"; refIdx: number; hypIdx: number }
  | { type: "del"; refIdx: number }
  | { type: "ins"; hypIdx: number };

function isInflectedFormOf(longer: string, shorter: string): boolean {
  if (longer.length < 3 || shorter.length < 2) return false;
  if (longer === `${shorter}s` || longer === `${shorter}es`) return true;
  if (shorter.endsWith("y") && longer === `${shorter.slice(0, -1)}ies`) return true;
  if (longer === `${shorter}d` || longer === `${shorter}ed`) return true;
  if (shorter.endsWith("y") && longer === `${shorter.slice(0, -1)}ied`) return true;
  const lastChar = shorter[shorter.length - 1];
  if (longer === `${shorter}${lastChar}ed`) return true;
  return false;
}

function isMissingFinalSound(refNorm: string, hypNorm: string): boolean {
  return isInflectedFormOf(refNorm, hypNorm) || isInflectedFormOf(hypNorm, refNorm);
}

function isFunctionWord(norm: string, weak?: boolean): boolean {
  return weak === true || FUNCTION_WORDS.has(norm);
}

function buildRefUnits(seg: DictationSegment): RefUnit[] {
  const sourceWords: readonly DictationWordTiming[] =
    seg.words.length > 0
      ? seg.words
      : seg.text
          .trim()
          .split(/\s+/)
          .filter((token) => token.length > 0)
          .map((t) => ({ t, s: seg.startMs, e: seg.endMs }));

  const units: RefUnit[] = [];
  for (let i = 0; i < sourceWords.length; i += 1) {
    const word = sourceWords[i];
    const norm = normalizeDictationToken(word.t);
    if (!norm) continue;
    const expanded = CONTRACTIONS[norm];
    if (expanded) {
      for (const part of expanded) {
        units.push({
          norm: part,
          display: part,
          originalDisplay: word.t,
          refIndex: i,
          s: word.s,
          e: word.e,
          weak: word.weak,
          fromContraction: true,
        });
      }
    } else {
      const clean = stripEdgePunct(word.t) || word.t;
      units.push({
        norm,
        display: clean,
        originalDisplay: word.t,
        refIndex: i,
        s: word.s,
        e: word.e,
        weak: word.weak,
        fromContraction: false,
      });
    }
  }
  return units;
}

function buildHypUnits(input: string): HypUnit[] {
  const rawTokens = input
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  const units: HypUnit[] = [];
  for (const token of rawTokens) {
    const norm = normalizeDictationToken(token);
    if (!norm) continue;
    const expanded = CONTRACTIONS[norm];
    if (expanded) {
      for (const part of expanded) {
        units.push({ norm: part, raw: part });
      }
    } else {
      const clean = stripEdgePunct(token) || token;
      units.push({ norm, raw: clean });
    }
  }
  return units;
}

function alignUnits(refUnits: readonly RefUnit[], hypUnits: readonly HypUnit[]): AlignOp[] {
  const m = refUnits.length;
  const n = hypUnits.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const rNorm = refUnits[i - 1].norm;
      const hNorm = hypUnits[j - 1].norm;
      const subCost =
        rNorm === hNorm ? 0 : isMissingFinalSound(rNorm, hNorm) ? SUB_FINAL_SOUND_COST : 1;
      dp[i][j] = Math.min(dp[i - 1][j - 1] + subCost, dp[i - 1][j] + 1, dp[i][j - 1] + 1);
    }
  }

  const ops: AlignOp[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const canDiag = i > 0 && j > 0;
    const subCost = canDiag
      ? refUnits[i - 1].norm === hypUnits[j - 1].norm
        ? 0
        : isMissingFinalSound(refUnits[i - 1].norm, hypUnits[j - 1].norm)
          ? SUB_FINAL_SOUND_COST
          : 1
      : Infinity;

    if (canDiag && subCost < 1 && Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < COST_EPS) {
      ops.push(
        subCost === 0
          ? { type: "match", refIdx: i - 1, hypIdx: j - 1 }
          : { type: "sub", refIdx: i - 1, hypIdx: j - 1 },
      );
      i -= 1;
      j -= 1;
    } else if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < COST_EPS) {
      ops.push({ type: "del", refIdx: i - 1 });
      i -= 1;
    } else if (j > 0 && Math.abs(dp[i][j] - (dp[i][j - 1] + 1)) < COST_EPS) {
      ops.push({ type: "ins", hypIdx: j - 1 });
      j -= 1;
    } else {
      ops.push({ type: "sub", refIdx: i - 1, hypIdx: j - 1 });
      i -= 1;
      j -= 1;
    }
  }

  ops.reverse();
  return ops;
}

function refAudioRange(seg: DictationSegment, unit: RefUnit): { startMs: number; endMs: number } {
  const startMs = Math.max(seg.startMs, Math.round(unit.s - AUDIO_PAD_MS));
  const endMs = Math.min(seg.endMs, Math.round(unit.e + AUDIO_PAD_MS));
  if (endMs > startMs) return { startMs, endMs };
  return { startMs: seg.startMs, endMs: seg.endMs };
}

function extraAudioRange(
  seg: DictationSegment,
  prevUnit: RefUnit | null,
  nextUnit: RefUnit | null,
): { startMs: number; endMs: number } {
  const prevEdge = prevUnit ? prevUnit.e : seg.startMs;
  const nextEdge = nextUnit ? nextUnit.s : seg.endMs;
  const low = Math.min(prevEdge, nextEdge);
  const high = Math.max(prevEdge, nextEdge);

  let startMs = Math.round(low - AUDIO_PAD_MS);
  let endMs = Math.round(high + AUDIO_PAD_MS);

  if (endMs - startMs < EXTRA_MIN_MS) {
    const center = Math.round((startMs + endMs) / 2);
    const half = Math.ceil(EXTRA_MIN_MS / 2);
    startMs = center - half;
    endMs = center + half;
  }

  if (startMs < seg.startMs) {
    const shift = seg.startMs - startMs;
    startMs = seg.startMs;
    endMs = Math.min(seg.endMs, endMs + shift);
  }
  if (endMs > seg.endMs) {
    const shift = endMs - seg.endMs;
    endMs = seg.endMs;
    startMs = Math.max(seg.startMs, startMs - shift);
  }

  if (endMs > startMs) return { startMs, endMs };
  return { startMs: seg.startMs, endMs: seg.endMs };
}

function buildExplanation(
  kind: DictationErrorKind,
  expected: string | null,
  actual: string | null,
): string {
  switch (kind) {
    case "missing-final-sound":
      return `Bạn thiếu âm cuối ở từ “${expected ?? ""}” (bạn gõ “${actual ?? ""}”). Âm cuối -s/-ed trong tiếng Anh thường rất nhẹ.`;
    case "missing-function-word":
      return `Từ chức năng “${expected ?? ""}” thường được đọc yếu và lướt nhanh nên dễ bị bỏ sót.`;
    case "missing-word":
      return `Bạn bỏ sót từ “${expected ?? ""}” trong câu gốc.`;
    case "wrong-word":
      return `Bạn gõ “${actual ?? ""}” thay vì “${expected ?? ""}”. Nghe lại để phân biệt phát âm hai từ.`;
    case "extra-word":
      return `Từ “${actual ?? ""}” không có trong câu gốc. Nghe lại đoạn kề để đối chiếu.`;
  }
}

export function gradeDictation(
  items: readonly DictationPublicItem[],
  segments: readonly DictationSegment[],
  answers: Record<string, string>,
): DictationGradeResponse {
  const segById = new Map<string, DictationSegment>();
  for (const seg of segments) {
    segById.set(seg.id, seg);
  }

  const byKindCounts = new Map<DictationErrorKind, number>();
  let totalErrors = 0;

  const results: DictationResultItem[] = items.map((item) => {
    const rawInput = (answers[item.id] ?? "").trim();
    const seg = segById.get(item.segmentId);
    if (!seg) {
      return {
        id: item.id,
        segmentId: item.segmentId,
        input: rawInput,
        score: 0,
        correctCount: 0,
        totalRefWords: 0,
        totalInputWords: 0,
        tokens: [],
        errors: [],
      };
    }

    const refUnits = buildRefUnits(seg);
    const hypUnits = buildHypUnits(rawInput);
    const ops = alignUnits(refUnits, hypUnits);

    const prevRefForOp: (RefUnit | null)[] = new Array<RefUnit | null>(ops.length).fill(null);
    const nextRefForOp: (RefUnit | null)[] = new Array<RefUnit | null>(ops.length).fill(null);

    let lastRef: RefUnit | null = null;
    for (let k = 0; k < ops.length; k += 1) {
      prevRefForOp[k] = lastRef;
      const op = ops[k];
      if (op.type !== "ins") {
        lastRef = refUnits[op.refIdx];
      }
    }

    let nextRef: RefUnit | null = null;
    for (let k = ops.length - 1; k >= 0; k -= 1) {
      nextRefForOp[k] = nextRef;
      const op = ops[k];
      if (op.type !== "ins") {
        nextRef = refUnits[op.refIdx];
      }
    }

    const tokens: DictationDiffToken[] = [];
    const errors: DictationErrorItem[] = [];
    let correctUnits = 0;

    for (let k = 0; k < ops.length; k += 1) {
      const op = ops[k];
      if (op.type === "match") {
        const unit = refUnits[op.refIdx];
        correctUnits += 1;
        const nextOp = ops[k + 1];
        if (
          unit.fromContraction &&
          nextOp &&
          nextOp.type === "match" &&
          refUnits[nextOp.refIdx].refIndex === unit.refIndex
        ) {
          correctUnits += 1;
          tokens.push({
            status: "correct",
            text: unit.originalDisplay,
            refIndex: unit.refIndex,
          });
          k += 1;
          continue;
        }
        tokens.push({
          status: "correct",
          text: unit.fromContraction ? unit.display : unit.originalDisplay,
          refIndex: unit.refIndex,
        });
        continue;
      }

      if (op.type === "del") {
        const unit = refUnits[op.refIdx];
        const kind: DictationErrorKind = isFunctionWord(unit.norm, unit.weak)
          ? "missing-function-word"
          : "missing-word";
        const range = refAudioRange(seg, unit);
        const errorIndex = errors.length;
        const expected = unit.display;
        errors.push({
          id: `${item.id}-e${errorIndex + 1}`,
          kind,
          expected,
          actual: null,
          refIndex: unit.refIndex,
          startMs: range.startMs,
          endMs: range.endMs,
          explanation: buildExplanation(kind, expected, null),
        });
        tokens.push({
          status: "missing",
          errorIndex,
          kind,
          expected,
          actual: null,
          startMs: range.startMs,
          endMs: range.endMs,
        });
        byKindCounts.set(kind, (byKindCounts.get(kind) ?? 0) + 1);
        totalErrors += 1;
        continue;
      }

      if (op.type === "sub") {
        const refUnit = refUnits[op.refIdx];
        const hypUnit = hypUnits[op.hypIdx];
        const kind: DictationErrorKind = isMissingFinalSound(refUnit.norm, hypUnit.norm)
          ? "missing-final-sound"
          : "wrong-word";
        const range = refAudioRange(seg, refUnit);
        const errorIndex = errors.length;
        const expected = refUnit.display;
        const actual = hypUnit.raw;
        errors.push({
          id: `${item.id}-e${errorIndex + 1}`,
          kind,
          expected,
          actual,
          refIndex: refUnit.refIndex,
          startMs: range.startMs,
          endMs: range.endMs,
          explanation: buildExplanation(kind, expected, actual),
        });
        tokens.push({
          status: "wrong",
          errorIndex,
          kind,
          expected,
          actual,
          startMs: range.startMs,
          endMs: range.endMs,
        });
        byKindCounts.set(kind, (byKindCounts.get(kind) ?? 0) + 1);
        totalErrors += 1;
        continue;
      }

      const hypUnit = hypUnits[op.hypIdx];
      const kind: DictationErrorKind = "extra-word";
      const range = extraAudioRange(seg, prevRefForOp[k], nextRefForOp[k]);
      const errorIndex = errors.length;
      const actual = hypUnit.raw;
      errors.push({
        id: `${item.id}-e${errorIndex + 1}`,
        kind,
        expected: null,
        actual,
        refIndex: null,
        startMs: range.startMs,
        endMs: range.endMs,
        explanation: buildExplanation(kind, null, actual),
      });
      tokens.push({
        status: "extra",
        errorIndex,
        kind,
        expected: null,
        actual,
        startMs: range.startMs,
        endMs: range.endMs,
      });
      byKindCounts.set(kind, (byKindCounts.get(kind) ?? 0) + 1);
      totalErrors += 1;
    }

    const denom = Math.max(refUnits.length, hypUnits.length);
    const score = denom > 0 ? Math.round((correctUnits / denom) * 10000) / 100 : 0;

    return {
      id: item.id,
      segmentId: item.segmentId,
      input: rawInput,
      score,
      correctCount: correctUnits,
      totalRefWords: refUnits.length,
      totalInputWords: hypUnits.length,
      tokens,
      errors,
    };
  });

  const totalSentences = results.length;
  const score =
    totalSentences > 0
      ? Math.round((results.reduce((sum, r) => sum + r.score, 0) / totalSentences) * 100) / 100
      : 0;

  const byKind: Partial<Record<DictationErrorKind, number>> = {};
  for (const kind of DICTATION_ERROR_KINDS) {
    const count = byKindCounts.get(kind);
    if (count && count > 0) {
      byKind[kind] = count;
    }
  }

  return {
    score,
    totalSentences,
    totalErrors,
    byKind,
    results,
  };
}

export function parseDictationAttemptBody(text: string): DictationAttemptBody | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }

  if (!isPlainObject(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length !== ALLOWED_BODY_KEYS.size || keys.some((k) => !ALLOWED_BODY_KEYS.has(k))) {
    return null;
  }

  if (raw.type !== "dictation") return null;
  if (!isValidLessonSlug(raw.slug)) return null;
  if (typeof raw.version !== "number" || !Number.isSafeInteger(raw.version) || raw.version < 1) {
    return null;
  }
  if (!isPlainObject(raw.answers)) return null;

  const answerKeys = Object.keys(raw.answers);
  if (answerKeys.length < 1 || answerKeys.length > 10) return null;

  const answers: Record<string, string> = {};
  for (const key of answerKeys) {
    if (!DICTATION_ID_RE.test(key)) return null;
    const val = raw.answers[key];
    if (typeof val !== "string" || val.length > 400 || CONTROL_CHAR_RE.test(val)) {
      return null;
    }
    answers[key] = val;
  }

  return {
    type: "dictation",
    slug: raw.slug,
    version: raw.version,
    answers,
  };
}
