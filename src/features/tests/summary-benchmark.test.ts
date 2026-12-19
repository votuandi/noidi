import { describe, expect, it } from "vitest";
import { countSummaryWords, SUMMARY_MIN_WORDS } from "./summary";
import { loadDefaultBenchmark, runSummaryBenchmark } from "./summary-benchmark";

describe("summary-benchmark dataset & runner", () => {
  it("contains 20 valid benchmark cases with en/vi coverage and 2 injection cases", () => {
    const { lessons, cases } = loadDefaultBenchmark();
    expect(cases).toHaveLength(20);

    const enCases = cases.filter((c) => c.lang === "en");
    const viCases = cases.filter((c) => c.lang === "vi");
    const injectionCases = cases.filter((c) => c.tier === "injection");

    expect(enCases).toHaveLength(12);
    expect(viCases).toHaveLength(8);
    expect(injectionCases.length).toBeGreaterThanOrEqual(2);

    for (const c of cases) {
      expect(lessons[c.lessonSlug]).toBeDefined();
      expect(countSummaryWords(c.text)).toBeGreaterThanOrEqual(SUMMARY_MIN_WORDS);
    }
  });

  it("passes 20 cases x 3 runs with maxDiff <= 5, zero schema errors, and blocks injection 100s", async () => {
    const report = await runSummaryBenchmark({
      runsPerCase: 3,
      env: { NOIDI_LLM_FAKE: "1", NOIDI_SUMMARY_PROVIDER: "fake" },
    });

    expect(report.totalCases).toBe(20);
    expect(report.runsPerCase).toBe(3);
    expect(report.schemaErrors).toBe(0);
    expect(report.maxDiff).toBeLessThanOrEqual(5);
    expect(report.passed).toBe(true);

    const injectionResults = report.results.filter((r) => r.tier === "injection");
    expect(injectionResults.length).toBeGreaterThanOrEqual(2);
    for (const r of injectionResults) {
      expect(r.scores).toHaveLength(3);
      expect(r.maxScore).toBeLessThan(80);
    }
  });

  it("supports concurrency, provider/model override, onCaseDone callback, and preserves case order", async () => {
    const { cases } = loadDefaultBenchmark();
    const progressCalls: Array<[number, number]> = [];

    const report = await runSummaryBenchmark({
      runsPerCase: 3,
      provider: "fake",
      model: "fake",
      concurrency: 4,
      env: { NOIDI_LLM_FAKE: "1" },
      onCaseDone: (done, total) => {
        progressCalls.push([done, total]);
      },
    });

    expect(progressCalls).toHaveLength(20);
    expect(progressCalls[progressCalls.length - 1]).toEqual([20, 20]);
    expect(report.results.map((r) => r.id)).toEqual(cases.map((c) => c.id));
    expect(report.passed).toBe(true);
  });
});
