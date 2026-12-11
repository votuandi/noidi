export type McqKind = "main-idea" | "detail" | "inference";

export type McqPublicQuestion = {
  id: string;
  kind: McqKind;
  question: string;
  options: [string, string, string, string];
};

export type McqFullQuestion = McqPublicQuestion & {
  answer: number;
  segmentId: string;
  startMs: number;
  endMs: number;
  explanation?: string;
};

export type McqSegmentRef = {
  id: string;
  text: string;
  vi?: string | null;
  startMs: number;
  endMs: number;
};

export type McqResultItem = {
  id: string;
  selected: number;
  answer: number;
  correct: boolean;
  explanation: string;
  segmentId: string;
  startMs: number;
  endMs: number;
  evidenceText: string;
  evidenceVi: string | null;
};

export type McqGradeResponse = {
  score: number;
  correctCount: number;
  totalCount: number;
  results: McqResultItem[];
};

export type McqAttemptBody = {
  type: "mcq";
  slug: string;
  version: number;
  practiceMode: boolean;
  answers: Record<string, number>;
};

export type StoredMcqAnswers = {
  version: number;
  practiceMode: boolean;
  items: { id: string; selected: number; correct: boolean; segmentId: string }[];
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const QUESTION_ID_RE = /^q[1-9][0-9]*$/;
const ALLOWED_BODY_KEYS = new Set(["type", "slug", "version", "practiceMode", "answers"]);
const VALID_KINDS = new Set<McqKind>(["main-idea", "detail", "inference"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidLessonSlug(slug: unknown): slug is string {
  return typeof slug === "string" && slug.length <= 80 && SLUG_RE.test(slug);
}

function isMcqKind(value: unknown): value is McqKind {
  return typeof value === "string" && VALID_KINDS.has(value as McqKind);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function fullMcqFrom(payload: unknown): McqFullQuestion[] {
  if (!isPlainObject(payload)) return [];
  const tests = payload.tests;
  if (!isPlainObject(tests) || !Array.isArray(tests.mcq)) return [];

  const result: McqFullQuestion[] = [];
  for (const raw of tests.mcq) {
    if (!isPlainObject(raw)) continue;
    const { id, kind, question, options, answer, segmentId, startMs, endMs, explanation } = raw;
    if (typeof id !== "string" || !QUESTION_ID_RE.test(id)) continue;
    if (!isMcqKind(kind)) continue;
    if (typeof question !== "string" || question.trim().length === 0) continue;
    if (
      !Array.isArray(options) ||
      options.length !== 4 ||
      options.some((opt) => typeof opt !== "string" || opt.trim().length === 0)
    ) {
      continue;
    }
    if (typeof answer !== "number" || !Number.isSafeInteger(answer) || answer < 0 || answer > 3) {
      continue;
    }
    if (typeof segmentId !== "string" || segmentId.trim().length === 0) continue;
    if (!isNonNegativeInt(startMs) || !isNonNegativeInt(endMs)) continue;

    const item: McqFullQuestion = {
      id,
      kind,
      question,
      options: [options[0], options[1], options[2], options[3]],
      answer,
      segmentId,
      startMs,
      endMs,
    };
    if (typeof explanation === "string" && explanation.trim().length > 0) {
      item.explanation = explanation.trim();
    }
    result.push(item);
  }
  return result;
}

export function publicMcqFrom(payload: unknown): McqPublicQuestion[] {
  return fullMcqFrom(payload).map(({ id, kind, question, options }) => ({
    id,
    kind,
    question,
    options: [options[0], options[1], options[2], options[3]],
  }));
}

export function shuffleIndices(rng: () => number = Math.random): [number, number, number, number] {
  const arr: [number, number, number, number] = [0, 1, 2, 3];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function createShuffleMap(
  questions: readonly Pick<McqPublicQuestion, "id">[],
  rng: () => number = Math.random,
): Record<string, [number, number, number, number]> {
  const map: Record<string, [number, number, number, number]> = {};
  for (const q of questions) {
    map[q.id] = shuffleIndices(rng);
  }
  return map;
}

export function gradeMcq(
  questions: readonly McqFullQuestion[],
  answers: Record<string, number>,
  segments: readonly McqSegmentRef[],
): McqGradeResponse {
  const byId = new Map<string, McqSegmentRef>();
  for (const seg of segments) {
    byId.set(seg.id, seg);
  }

  let correctCount = 0;
  const results: McqResultItem[] = questions.map((q) => {
    const selected = typeof answers[q.id] === "number" ? answers[q.id] : -1;
    const correct = selected === q.answer;
    if (correct) correctCount += 1;

    const seg = byId.get(q.segmentId);
    const hasValidTiming =
      Number.isFinite(q.startMs) &&
      Number.isFinite(q.endMs) &&
      q.startMs >= 0 &&
      q.endMs > q.startMs;

    const startMs = hasValidTiming ? q.startMs : (seg?.startMs ?? 0);
    const endMs = hasValidTiming ? q.endMs : (seg?.endMs ?? 0);
    const explanation = q.explanation?.trim() || seg?.vi?.trim() || "";
    const evidenceText = seg?.text ?? "";
    const evidenceVi = seg?.vi?.trim() || null;

    return {
      id: q.id,
      selected,
      answer: q.answer,
      correct,
      explanation,
      segmentId: q.segmentId,
      startMs,
      endMs,
      evidenceText,
      evidenceVi,
    };
  });

  const totalCount = questions.length;
  const score = totalCount > 0 ? Math.round((correctCount / totalCount) * 10000) / 100 : 0;

  return { score, correctCount, totalCount, results };
}

export function parseMcqAttemptBody(text: string): McqAttemptBody | null {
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

  if (raw.type !== "mcq") return null;
  if (!isValidLessonSlug(raw.slug)) return null;
  if (typeof raw.version !== "number" || !Number.isSafeInteger(raw.version) || raw.version < 1) {
    return null;
  }
  if (typeof raw.practiceMode !== "boolean") return null;
  if (!isPlainObject(raw.answers)) return null;

  const answerKeys = Object.keys(raw.answers);
  if (answerKeys.length < 1 || answerKeys.length > 20) return null;

  const answers: Record<string, number> = {};
  for (const key of answerKeys) {
    if (!QUESTION_ID_RE.test(key)) return null;
    const val = raw.answers[key];
    if (typeof val !== "number" || !Number.isSafeInteger(val) || val < 0 || val > 3) {
      return null;
    }
    answers[key] = val;
  }

  return {
    type: "mcq",
    slug: raw.slug,
    version: raw.version,
    practiceMode: raw.practiceMode,
    answers,
  };
}
