import { isValidLessonSlug } from "./mcq";

export type GapKind =
  | "final-s"
  | "final-ed"
  | "weak-form"
  | "linking"
  | "number"
  | "proper-noun";

export type GapErrorGroup = "final-sound" | "weak-form" | "linking" | "number-name";

export type GapStatus = "correct" | "near" | "wrong";

export type GapPublicItem = {
  id: string;
  segmentId: string;
  wordStart: number;
  wordCount: number;
};

export type GapFullItem = GapPublicItem & {
  kind: GapKind;
  answers: string[];
};

export type GapSegment = {
  id: string;
  speaker?: string | null;
  text: string;
  words: readonly string[];
  startMs: number;
  endMs: number;
};

export type GapGroupStat = {
  correct: number;
  near: number;
  wrong: number;
  total: number;
  accuracy: number;
};

export type GapResultItem = {
  id: string;
  segmentId: string;
  kind: GapKind;
  group: GapErrorGroup;
  input: string;
  status: GapStatus;
  canonicalAnswer: string;
  acceptedAnswers: string[];
};

export type GapGradeResponse = {
  score: number;
  correctCount: number;
  nearCount: number;
  wrongCount: number;
  totalCount: number;
  byGroup: Partial<Record<GapErrorGroup, GapGroupStat>>;
  results: GapResultItem[];
};

export type GapAttemptBody = {
  type: "gap";
  slug: string;
  version: number;
  answers: Record<string, string>;
};

export type StoredGapAnswers = {
  version: number;
  items: {
    id: string;
    segmentId: string;
    kind: GapKind;
    group: GapErrorGroup;
    input: string;
    status: GapStatus;
  }[];
  byGroup: Partial<Record<GapErrorGroup, GapGroupStat>>;
};

export type SegmentRun =
  | { type: "text"; text: string }
  | { type: "gap"; gap: GapPublicItem; leadingPunct: string; trailingPunct: string };

export const GAP_ERROR_GROUPS: readonly GapErrorGroup[] = [
  "final-sound",
  "weak-form",
  "linking",
  "number-name",
];

const GAP_ID_RE = /^g[1-9][0-9]*$/;
const ALLOWED_BODY_KEYS = new Set(["type", "slug", "version", "answers"]);
const VALID_KINDS = new Set<GapKind>([
  "final-s",
  "final-ed",
  "weak-form",
  "linking",
  "number",
  "proper-noun",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGapKind(value: unknown): value is GapKind {
  return typeof value === "string" && VALID_KINDS.has(value as GapKind);
}

export function gapErrorGroup(kind: GapKind): GapErrorGroup {
  switch (kind) {
    case "final-s":
    case "final-ed":
      return "final-sound";
    case "weak-form":
      return "weak-form";
    case "linking":
      return "linking";
    case "number":
    case "proper-noun":
      return "number-name";
  }
}

export function fullGapsFrom(payload: unknown): GapFullItem[] {
  if (!isPlainObject(payload)) return [];
  const tests = payload.tests;
  if (!isPlainObject(tests) || !Array.isArray(tests.gaps)) return [];

  const result: GapFullItem[] = [];
  for (const raw of tests.gaps) {
    if (!isPlainObject(raw)) continue;
    const { id, segmentId, wordStart, wordCount, kind, answers } = raw;
    if (typeof id !== "string" || !GAP_ID_RE.test(id)) continue;
    if (typeof segmentId !== "string" || segmentId.trim().length === 0) continue;
    if (typeof wordStart !== "number" || !Number.isSafeInteger(wordStart) || wordStart < 0) {
      continue;
    }
    if (
      typeof wordCount !== "number" ||
      !Number.isSafeInteger(wordCount) ||
      wordCount < 1 ||
      wordCount > 4
    ) {
      continue;
    }
    if (!isGapKind(kind)) continue;
    if (!Array.isArray(answers) || answers.some((a) => typeof a !== "string")) continue;

    const cleanedAnswers = answers
      .map((a) => (a as string).trim())
      .filter((a) => a.length > 0);
    if (cleanedAnswers.length === 0) continue;

    result.push({
      id,
      segmentId,
      wordStart,
      wordCount,
      kind,
      answers: cleanedAnswers,
    });
  }
  return result;
}

export function publicGapsFrom(payload: unknown): GapPublicItem[] {
  return fullGapsFrom(payload).map(({ id, segmentId, wordStart, wordCount }) => ({
    id,
    segmentId,
    wordStart,
    wordCount,
  }));
}

export function normalizeGapText(raw: string): string {
  const lowered = raw.toLowerCase().replace(/[’‘]/g, "'");
  const tokens = lowered
    .split(/\s+/)
    .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((token) => token.length > 0);
  return tokens.join(" ");
}

export function damerauLevenshtein(a: string, b: string): number {
  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0),
  );

  for (let i = 0; i <= lenA; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lenB; j += 1) dp[0][j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    for (let j = 1; j <= lenB; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = best;
    }
  }
  return dp[lenA][lenB];
}

export function isNearMatch(input: string, answer: string, kind: GapKind): boolean {
  const normInput = normalizeGapText(input);
  const normAnswer = normalizeGapText(answer);
  if (normInput === "" || normAnswer === "") return false;

  const inWords = normInput.split(" ");
  const ansWords = normAnswer.split(" ");
  if (inWords.length !== ansWords.length) return false;

  let diffIdx = -1;
  for (let i = 0; i < inWords.length; i += 1) {
    if (inWords[i] !== ansWords[i]) {
      if (diffIdx !== -1) return false;
      diffIdx = i;
    }
  }
  if (diffIdx === -1) return false;

  const wIn = inWords[diffIdx];
  const wAns = ansWords[diffIdx];

  const letterCount = (wAns.match(/\p{L}/gu) ?? []).length;
  if (letterCount <= 5) return false;

  if (
    kind === "final-s" &&
    (wAns === `${wIn}s` || wAns === `${wIn}es` || wIn === `${wAns}s` || wIn === `${wAns}es`)
  ) {
    return false;
  }
  if (
    kind === "final-ed" &&
    (wAns === `${wIn}d` || wAns === `${wIn}ed` || wIn === `${wAns}d` || wIn === `${wAns}ed`)
  ) {
    return false;
  }

  return damerauLevenshtein(wIn, wAns) === 1;
}

export function gradeGaps(
  gaps: readonly GapFullItem[],
  answers: Record<string, string>,
): GapGradeResponse {
  let correctCount = 0;
  let nearCount = 0;
  let wrongCount = 0;

  const groupBuckets = new Map<GapErrorGroup, { correct: number; near: number; wrong: number }>();

  const results: GapResultItem[] = gaps.map((gap) => {
    const rawInput = (answers[gap.id] ?? "").trim();
    const normInput = normalizeGapText(rawInput);
    const normAnswers = gap.answers.map(normalizeGapText);

    let status: GapStatus;
    if (normInput !== "" && normAnswers.some((a) => a !== "" && a === normInput)) {
      status = "correct";
      correctCount += 1;
    } else if (normInput !== "" && normAnswers.some((a) => isNearMatch(normInput, a, gap.kind))) {
      status = "near";
      nearCount += 1;
    } else {
      status = "wrong";
      wrongCount += 1;
    }

    const group = gapErrorGroup(gap.kind);
    const bucket = groupBuckets.get(group) ?? { correct: 0, near: 0, wrong: 0 };
    bucket[status] += 1;
    groupBuckets.set(group, bucket);

    return {
      id: gap.id,
      segmentId: gap.segmentId,
      kind: gap.kind,
      group,
      input: rawInput,
      status,
      canonicalAnswer: gap.answers[0] ?? "",
      acceptedAnswers: [...gap.answers],
    };
  });

  const totalCount = gaps.length;
  const score =
    totalCount > 0 ? Math.round(((correctCount + nearCount) / totalCount) * 10000) / 100 : 0;

  const byGroup: Partial<Record<GapErrorGroup, GapGroupStat>> = {};
  for (const group of GAP_ERROR_GROUPS) {
    const bucket = groupBuckets.get(group);
    if (!bucket) continue;
    const total = bucket.correct + bucket.near + bucket.wrong;
    if (total === 0) continue;
    byGroup[group] = {
      correct: bucket.correct,
      near: bucket.near,
      wrong: bucket.wrong,
      total,
      accuracy: Math.round(((bucket.correct + bucket.near) / total) * 10000) / 100,
    };
  }

  return {
    score,
    correctCount,
    nearCount,
    wrongCount,
    totalCount,
    byGroup,
    results,
  };
}

export function buildSegmentRuns(
  words: readonly string[],
  segmentGaps: readonly GapPublicItem[],
): SegmentRun[] {
  const sorted = [...segmentGaps].sort((a, b) =>
    a.wordStart !== b.wordStart ? a.wordStart - b.wordStart : a.id.localeCompare(b.id),
  );

  const runs: SegmentRun[] = [];
  let cursor = 0;

  for (const gap of sorted) {
    const start = Math.max(0, Math.min(gap.wordStart, words.length));
    const end = Math.max(start, Math.min(start + gap.wordCount, words.length));
    if (start < cursor || start >= end) continue;

    if (start > cursor) {
      runs.push({ type: "text", text: words.slice(cursor, start).join(" ") });
    }

    const firstWord = words[start] ?? "";
    const lastWord = words[end - 1] ?? "";
    const leadMatch = firstWord.match(/^[^\p{L}\p{N}]+/u);
    const leadingPunct = leadMatch ? leadMatch[0] : "";
    let trailingPunct = "";
    if (!(start === end - 1 && leadingPunct.length === firstWord.length)) {
      const trailMatch = lastWord.match(/[^\p{L}\p{N}]+$/u);
      trailingPunct = trailMatch ? trailMatch[0] : "";
    }

    runs.push({ type: "gap", gap, leadingPunct, trailingPunct });
    cursor = end;
  }

  if (cursor < words.length) {
    runs.push({ type: "text", text: words.slice(cursor).join(" ") });
  }

  return runs;
}

export function parseGapAttemptBody(text: string): GapAttemptBody | null {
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

  if (raw.type !== "gap") return null;
  if (!isValidLessonSlug(raw.slug)) return null;
  if (typeof raw.version !== "number" || !Number.isSafeInteger(raw.version) || raw.version < 1) {
    return null;
  }
  if (!isPlainObject(raw.answers)) return null;

  const answerKeys = Object.keys(raw.answers);
  if (answerKeys.length < 1 || answerKeys.length > 20) return null;

  const answers: Record<string, string> = {};
  for (const key of answerKeys) {
    if (!GAP_ID_RE.test(key)) return null;
    const val = raw.answers[key];
    if (typeof val !== "string" || val.length > 120 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(val)) {
      return null;
    }
    answers[key] = val;
  }

  return {
    type: "gap",
    slug: raw.slug,
    version: raw.version,
    answers,
  };
}
