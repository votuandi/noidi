import type { CaptionMode } from "../player/captions";
export type PassNumber = 1 | 2 | 3;
export type LessonStepId = "vocab" | "listen-1" | "listen-2" | "listen-3" | "test" | "shadowing" | "summary";
export type ListenProgress = { step: "listen" | "test"; listenPasses: 0 | 1 | 2 | 3 };
export const SELF_RATINGS = [0, 25, 50, 75, 100] as const;
export type SelfRating = typeof SELF_RATINGS[number];
export type MainIdeaQuestion = { question: string; options: string[] };
export function currentPass(p: ListenProgress): PassNumber | null { return p.step === "listen" ? Math.min(p.listenPasses + 1, 3) as PassNumber : null; }
export function passConfig(pass: PassNumber): { captionScope: `listen-${PassNumber}`; defaultCaptionMode: CaptionMode; persistCaptions: boolean; showLoops: boolean; asksMainIdea: boolean; asksRating: boolean } {
  return { captionScope: `listen-${pass}`, defaultCaptionMode: pass === 2 ? "en" : "off", persistCaptions: pass === 2, showLoops: pass === 2, asksMainIdea: pass === 1, asksRating: pass !== 2 };
}
export function stepStates(progress: ListenProgress, mode: "learner" | "preview"): Record<LessonStepId, { status: "done" | "current" | "locked" | "soon" | "open"; enabled: boolean }> {
  const p: ListenProgress = mode === "preview" ? { step: "listen", listenPasses: 0 } : progress;
  const listen = (n: PassNumber) => ({ status: n <= p.listenPasses ? "done" as const : n === currentPass(p) ? "current" as const : "locked" as const, enabled: mode === "preview" || n <= p.listenPasses || n === currentPass(p) });
  return { vocab: { status: "open", enabled: true }, "listen-1": listen(1), "listen-2": listen(2), "listen-3": listen(3), test: { status: p.step === "test" ? "current" : mode === "preview" || p.listenPasses >= 1 ? "open" : "locked", enabled: mode === "preview" || p.listenPasses >= 1 || p.step === "test" }, shadowing: { status: "open", enabled: true }, summary: { status: "soon", enabled: mode === "preview" } };
}
export function initialView(p: ListenProgress, { hasProgress, wantsVocab, wantsShadowing }: { hasProgress: boolean; wantsVocab: boolean; wantsShadowing?: boolean }): LessonStepId { return wantsShadowing ? "shadowing" : wantsVocab || !hasProgress ? "vocab" : p.step === "test" ? "test" : `listen-${currentPass(p)}` as LessonStepId; }
export function shouldRecordLessonSession(mode: "learner" | "preview", alreadyRecorded: boolean): boolean { return mode === "learner" && !alreadyRecorded; }
export function mainIdeaFrom(tests: unknown): (MainIdeaQuestion & { answer: number }) | null {
  if (!tests || typeof tests !== "object" || !("mcq" in tests) || !Array.isArray(tests.mcq)) return null;
  const q = tests.mcq.find(q => q && q.kind === "main-idea");
  return q && typeof q.question === "string" && q.question.trim() && Array.isArray(q.options) && q.options.length === 4 && q.options.every((o: unknown) => typeof o === "string") && Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 ? { question: q.question, options: q.options, answer: q.answer } : null;
}
type Base = { slug: string; version: number };
export type ListenPassBody = Base & ({ action: "check-main-idea"; answer: number } | { action: "skip-to-test" } | { action: "complete"; pass: PassNumber; captionsUsed: boolean; answer: number | null; rating: SelfRating | null });
export function parseListenPassBody(text: string): ListenPassBody | null {
  try {
    const b = JSON.parse(text);
    if (!b || typeof b !== "object" || Array.isArray(b) || typeof b.slug !== "string" || b.slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.slug) || !Number.isSafeInteger(b.version) || b.version < 1) return null;
    const answer = (a: unknown) => typeof a === "number" && Number.isInteger(a) && a >= 0 && a <= 3;
    const keys = b.action === "skip-to-test" ? ["action", "slug", "version"] : b.action === "check-main-idea" ? ["action", "slug", "version", "answer"] : b.action === "complete" ? ["action", "slug", "version", "pass", "captionsUsed", "answer", "rating"] : [];
    if (Object.keys(b).length !== keys.length || !keys.every(k => Object.hasOwn(b, k))) return null;
    if (b.action === "check-main-idea") return answer(b.answer) ? b : null;
    if (b.action === "skip-to-test") return b;
    if (![1, 2, 3].includes(b.pass) || typeof b.captionsUsed !== "boolean" || !(b.answer === null || answer(b.answer))) return null;
    if (b.pass === 2 ? b.answer !== null || b.rating !== null : !SELF_RATINGS.includes(b.rating) || (b.pass === 3 && b.answer !== null)) return null;
    return b;
  } catch { return null; }
}
