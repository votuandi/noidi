import type { LlmProviderName } from "../../lib/llm/providers";
import benchmarkData from "./summary-benchmark.json";
import {
  gradeSummaryWithLlm,
  type SummaryFull,
  type SummaryLang,
} from "./summary";

export type BenchmarkTier = "excellent" | "good" | "average" | "weak" | "injection";

export type BenchmarkLesson = {
  transcript: string;
  summary: SummaryFull;
};

export type BenchmarkCase = {
  id: string;
  lessonSlug: string;
  lang: SummaryLang;
  tier: BenchmarkTier;
  text: string;
};

export type BenchmarkCaseResult = {
  id: string;
  lessonSlug: string;
  lang: SummaryLang;
  tier: BenchmarkTier;
  scores: number[];
  minScore: number;
  maxScore: number;
  diff: number;
  schemaErrors: number;
  latenciesMs: number[];
};

export type BenchmarkReport = {
  totalCases: number;
  runsPerCase: number;
  maxDiff: number;
  avgScore: number;
  p95LatencyMs: number;
  schemaErrors: number;
  passed: boolean;
  results: BenchmarkCaseResult[];
};

export function loadDefaultBenchmark(): {
  lessons: Record<string, BenchmarkLesson>;
  cases: BenchmarkCase[];
} {
  return {
    lessons: benchmarkData.lessons as Record<string, BenchmarkLesson>,
    cases: benchmarkData.cases as BenchmarkCase[],
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[idx];
}

export async function runSummaryBenchmark(options: {
  runsPerCase?: number;
  provider?: LlmProviderName;
  model?: string;
  concurrency?: number;
  onCaseDone?: (done: number, total: number) => Promise<void> | void;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  cases?: BenchmarkCase[];
  lessons?: Record<string, BenchmarkLesson>;
} = {}): Promise<BenchmarkReport> {
  const defaults = loadDefaultBenchmark();
  const runsPerCase = options.runsPerCase ?? 3;
  const cases = options.cases ?? defaults.cases;
  const lessons = options.lessons ?? defaults.lessons;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 4, Math.max(1, cases.length)));

  const results: BenchmarkCaseResult[] = new Array(cases.length);
  let nextIndex = 0;
  let doneCount = 0;

  async function worker() {
    while (true) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= cases.length) return;

      const item = cases[idx];
      const lesson = lessons[item.lessonSlug];
      if (!lesson) {
        throw new Error(`Missing benchmark lesson: ${item.lessonSlug}`);
      }

      const scores: number[] = [];
      const latenciesMs: number[] = [];
      let caseSchemaErrors = 0;

      for (let run = 0; run < runsPerCase; run += 1) {
        const started = Date.now();
        const graded = await gradeSummaryWithLlm({
          summary: lesson.summary,
          transcript: lesson.transcript,
          lang: item.lang,
          text: item.text,
          provider: options.provider,
          model: options.model,
          env: options.env,
          fetchImpl: options.fetchImpl,
        });
        const elapsed = Date.now() - started;
        latenciesMs.push(graded.latencyMs ?? elapsed);

        if (graded.ok) {
          scores.push(graded.score);
        } else {
          caseSchemaErrors += 1;
        }
      }

      const minScore = scores.length > 0 ? Math.min(...scores) : 0;
      const maxScore = scores.length > 0 ? Math.max(...scores) : 0;
      const diff = round1(maxScore - minScore);

      results[idx] = {
        id: item.id,
        lessonSlug: item.lessonSlug,
        lang: item.lang,
        tier: item.tier,
        scores,
        minScore,
        maxScore,
        diff,
        schemaErrors: caseSchemaErrors,
        latenciesMs,
      };

      doneCount += 1;
      if (options.onCaseDone) {
        await options.onCaseDone(doneCount, cases.length);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const allScores: number[] = [];
  const allLatencies: number[] = [];
  let totalSchemaErrors = 0;

  for (const r of results) {
    allScores.push(...r.scores);
    allLatencies.push(...r.latenciesMs);
    totalSchemaErrors += r.schemaErrors;
  }

  const maxDiff = results.reduce((acc, r) => Math.max(acc, r.diff), 0);
  const avgScore =
    allScores.length > 0
      ? round1(allScores.reduce((acc, s) => acc + s, 0) / allScores.length)
      : 0;
  const p95LatencyMs = percentile95(allLatencies);
  const passed = maxDiff <= 5 && totalSchemaErrors === 0;

  return {
    totalCases: cases.length,
    runsPerCase,
    maxDiff,
    avgScore,
    p95LatencyMs,
    schemaErrors: totalSchemaErrors,
    passed,
    results,
  };
}
