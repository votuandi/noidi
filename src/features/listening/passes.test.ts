import { expect, it } from "vitest";
import { currentPass, initialView, mainIdeaFrom, parseListenPassBody, passConfig, shouldRecordLessonSession, stepStates } from "./passes";
it("derives steps from progress and opens every preview step", () => {
  for (const listenPasses of [0, 1, 3] as const) {
    const p = { step: "listen" as const, listenPasses };
    const states = stepStates(p, "learner");
    for (const n of [1, 2, 3] as const) expect(states[`listen-${n}`].status).toBe(n <= listenPasses ? "done" : n === currentPass(p) ? "current" : "locked");
    expect(states.test.enabled).toBe(listenPasses >= 1);
    expect(states.test.status).toBe(listenPasses >= 1 ? "open" : "locked");
    expect(states.summary.enabled).toBe(false);
    const previewStates = stepStates(p, "preview");
    expect(Object.values(previewStates).every(s => s.enabled)).toBe(true);
    expect(previewStates.test.status).toBe("open");
  }
  expect(currentPass({ step: "test", listenPasses: 1 })).toBeNull();
  const atTest = stepStates({ step: "test", listenPasses: 1 }, "learner");
  expect(atTest["listen-2"].status).toBe("locked");
  expect(atTest.test).toEqual({ status: "current", enabled: true });
  expect(initialView({ step: "test", listenPasses: 1 }, { hasProgress: true, wantsVocab: false })).toBe("test");
  expect(initialView({ step: "listen", listenPasses: 1 }, { hasProgress: false, wantsVocab: false })).toBe("vocab");
  expect(initialView({ step: "listen", listenPasses: 0 }, { hasProgress: false, wantsVocab: false, wantsShadowing: true })).toBe("shadowing");
  expect(initialView({ step: "test", listenPasses: 2 }, { hasProgress: true, wantsVocab: true, wantsShadowing: true })).toBe("shadowing");
  expect(initialView({ step: "listen", listenPasses: 1 }, { hasProgress: true, wantsVocab: false, wantsShadowing: false })).toBe("listen-2");
});
it("only records lesson session once in learner mode and never in preview mode", () => {
  expect(shouldRecordLessonSession("learner", false)).toBe(true);
  expect(shouldRecordLessonSession("learner", true)).toBe(false);
  expect(shouldRecordLessonSession("preview", false)).toBe(false);
  expect(shouldRecordLessonSession("preview", true)).toBe(false);
});
it("sets captions and loops per pass", () => {
  expect(passConfig(1)).toMatchObject({ defaultCaptionMode: "off", persistCaptions: false, showLoops: false, asksRating: true });
  expect(passConfig(2)).toMatchObject({ defaultCaptionMode: "en", showLoops: true, asksRating: false });
  expect(passConfig(3)).toMatchObject({ defaultCaptionMode: "off", showLoops: false });
});
it("extracts only a valid main idea", () => {
  const q = { kind: "main-idea", question: "Why?", options: ["a", "b", "c", "d"], answer: 2 };
  expect(mainIdeaFrom(undefined)).toBeNull();
  expect(mainIdeaFrom({ mcq: [{ kind: "detail" }, q] })).toEqual({ question: q.question, options: q.options, answer: 2 });
  expect(mainIdeaFrom({ mcq: [{ ...q, answer: 4 }] })).toBeNull();
});
it("rejects invalid action contracts", () => {
  const b = { action: "complete", slug: "a", version: 1, pass: 1, captionsUsed: false, answer: 0, rating: 50 };
  expect(parseListenPassBody(JSON.stringify(b))).toEqual(b);
  for (const change of [{ extra: 1 }, { rating: 30 }, { pass: 2 }, { pass: 3 }, { version: 0 }, { slug: "../bad" }]) expect(parseListenPassBody(JSON.stringify({ ...b, ...change }))).toBeNull();
  expect(parseListenPassBody(JSON.stringify({ action: "complete", slug: "a", version: 1 }))).toBeNull();
});
