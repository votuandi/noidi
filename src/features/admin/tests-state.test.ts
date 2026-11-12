import { expect, it } from "vitest";
import { issuesFor, parseTestsCheck } from "./tests-state";
const tests = {
  transcriptSha256: "hash", generator: { provider: "fake", model: "fake", effort: "medium", createdAt: "now", inputTokens: 0, outputTokens: 0 },
  mcq: [{ id: "q1", kind: "detail", question: "?", options: ["a", "b", "c", "d"], answer: 0, segmentId: "s1", evidence: "three word quote" }],
  gaps: [{ id: "g1", segmentId: "s1", wordStart: 0, wordCount: 1, answers: ["a"], kind: "weak-form" }], dictation: [{ id: "d1", segmentId: "s1" }],
  summary: { prompt: "Tóm tắt", lang: "en", keyPoints: [{ text: "point", weight: 1, segmentIds: ["s1"] }], sample: "sample" }, shadow: ["s1"],
  manual: { mcq: false, gaps: true, dictation: false, summary: false, shadow: false }, firstPass: true,
};
it("parser accepts states and filters issues", () => {
  const issue = { code: "gap-count", severity: "error", part: "gaps", itemId: null, message: "Thiếu" } as const;
  expect(parseTestsCheck({ ok: true, state: "ok", tests, issues: [issue] })?.tests).toEqual(tests);
  expect(parseTestsCheck({ ok: true, state: "missing", tests: null, issues: [] })?.state).toBe("missing");
  expect(issuesFor([issue], "gaps", null)).toEqual([issue]);
  expect(issuesFor([issue], "mcq", null)).toEqual([]);
});
it("rejects malformed nested payloads without throwing", () => {
  for (const value of [null, {}, { ok: true, state: "ok", tests: null, issues: [] }, ...[
    { ...tests, manual: {} }, { ...tests, mcq: [{ ...tests.mcq[0], answer: 4 }] }, { ...tests, summary: { ...tests.summary, keyPoints: [null] } },
    { ...tests, generator: { ...tests.generator, inputTokens: "0" } }, { ...tests, gaps: [null] },
  ].map((t) => ({ ok: true, state: "ok", tests: t, issues: [] })), { ok: true, state: "missing", tests: null, issues: [{ part: "other" }] }]) expect(parseTestsCheck(value)).toBeNull();
});
