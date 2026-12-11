export const TESTS_PARTS = ["mcq", "gaps", "dictation", "summary", "shadow"] as const;
export type TestsPart = typeof TESTS_PARTS[number];
export type Issue = { code: string; severity: "error" | "warning"; part: TestsPart; itemId: string | null; message: string };
export type TestsFile = {
  transcriptSha256: string;
  generator: { provider: string; model: string; effort: string; createdAt: string; inputTokens: number; outputTokens: number };
  mcq: { id: string; kind: "main-idea" | "detail" | "inference"; question: string; options: string[]; answer: number; segmentId: string; evidence: string; explanation?: string }[];
  gaps: { id: string; segmentId: string; wordStart: number; wordCount: number; answers: string[]; kind: "final-s" | "final-ed" | "weak-form" | "linking" | "number" | "proper-noun" }[];
  dictation: { id: string; segmentId: string }[];
  summary: { prompt: string; lang: "vi" | "en"; keyPoints: { text: string; weight: number; segmentIds: string[] }[]; sample: string };
  shadow: string[];
  manual: Record<TestsPart, boolean>;
  firstPass: boolean | null;
};
export type TestsEdits = Pick<TestsFile, TestsPart>;
export type TestsCheck = { state: "missing" | "invalid" | "stale" | "ok"; tests: TestsFile | null; issues: Issue[] };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const integer = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const fields = (v: Record<string, unknown>, keys: string[]) => keys.every((k) => typeof v[k] === "string");
function testsFile(v: unknown): v is TestsFile {
  if (!object(v) || typeof v.transcriptSha256 !== "string" || !object(v.generator) || !fields(v.generator, ["provider", "model", "effort", "createdAt"]) || !integer(v.generator.inputTokens) || !integer(v.generator.outputTokens) || !object(v.manual) || !TESTS_PARTS.every((p) => typeof (v.manual as Record<string, unknown>)[p] === "boolean") || !(v.firstPass === null || typeof v.firstPass === "boolean")) return false;
  if (!Array.isArray(v.mcq) || !v.mcq.every((q: unknown) => object(q) && fields(q, ["id", "question", "segmentId", "evidence"]) && (q.explanation === undefined || typeof q.explanation === "string") && typeof q.kind === "string" && ["main-idea", "detail", "inference"].includes(q.kind) && strings(q.options) && q.options.length === 4 && integer(q.answer) && q.answer < 4)) return false;
  if (!Array.isArray(v.gaps) || !v.gaps.every((g: unknown) => object(g) && fields(g, ["id", "segmentId"]) && integer(g.wordStart) && integer(g.wordCount) && g.wordCount >= 1 && g.wordCount <= 4 && strings(g.answers) && typeof g.kind === "string" && ["final-s", "final-ed", "weak-form", "linking", "number", "proper-noun"].includes(g.kind))) return false;
  if (!Array.isArray(v.dictation) || !v.dictation.every((d: unknown) => object(d) && fields(d, ["id", "segmentId"])) || !strings(v.shadow) || !object(v.summary)) return false;
  const s = v.summary;
  return fields(s, ["prompt", "sample"]) && (s.lang === "vi" || s.lang === "en") && Array.isArray(s.keyPoints) && s.keyPoints.every((p: unknown) => object(p) && typeof p.text === "string" && integer(p.weight) && p.weight >= 1 && p.weight <= 3 && strings(p.segmentIds));
}
function issue(v: unknown): v is Issue {
  return object(v) && fields(v, ["code", "message"]) && (v.severity === "error" || v.severity === "warning") && TESTS_PARTS.some((p) => p === v.part) && (v.itemId === null || typeof v.itemId === "string");
}
export function parseTestsCheck(value: unknown): TestsCheck | null {
  if (!object(value) || value.ok !== true || !["missing", "invalid", "stale", "ok"].includes(String(value.state)) || !Array.isArray(value.issues) || !value.issues.every(issue)) return null;
  if (value.tests !== null && !testsFile(value.tests)) return null;
  if ((value.state === "ok" || value.state === "stale") && value.tests === null) return null;
  return { state: value.state as TestsCheck["state"], tests: value.tests, issues: value.issues };
}
export const issuesFor = (issues: Issue[], part: TestsPart, itemId: string | null) => issues.filter((i) => i.part === part && i.itemId === itemId);
