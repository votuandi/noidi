#!/usr/bin/env node
/**
 * Chạy bộ kiểm thử 20 bài tóm tắt mẫu × 3 lần (60 lượt chấm) và in báo cáo độ ổn định.
 * Ví dụ:
 *   NOIDI_LLM_FAKE=1 NOIDI_SUMMARY_PROVIDER=fake node scripts/summary-benchmark.mjs
 *   NOIDI_SUMMARY_PROVIDER=anthropic ANTHROPIC_API_KEY=... node scripts/summary-benchmark.mjs
 */
import { createServer } from "vite";

const runsArg = process.argv.find((arg) => arg.startsWith("--runs="));
const runsPerCase = runsArg ? Math.max(1, Number.parseInt(runsArg.split("=")[1], 10) || 3) : 3;
const provider =
  process.env.NOIDI_SUMMARY_PROVIDER || process.env.NOIDI_LLM_PROVIDER || "anthropic";

console.log(`Đang chạy summary-benchmark (20 bài × ${runsPerCase} lần, provider=${provider})...`);

const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const mod = await server.ssrLoadModule("/src/features/tests/summary-benchmark.ts");
  const report = await mod.runSummaryBenchmark({
    runsPerCase,
    env: process.env,
  });

  console.log("");
  console.log("ID          | Lang | Tier      | Scores               | Diff | Errors");
  console.log("------------|------|-----------|----------------------|------|-------");
  for (const r of report.results) {
    const scores = r.scores.map((s) => s.toFixed(1)).join(", ").padEnd(20);
    console.log(
      `${r.id.padEnd(11)} | ${r.lang.padEnd(4)} | ${r.tier.padEnd(9)} | ${scores} | ${r.diff
        .toFixed(1)
        .padStart(4)} | ${String(r.schemaErrors).padStart(6)}`,
    );
  }
  console.log("");
  console.log(
    "Tổng kết:",
    JSON.stringify({
      totalCases: report.totalCases,
      runsPerCase: report.runsPerCase,
      maxDiff: report.maxDiff,
      avgScore: report.avgScore,
      p95LatencyMs: report.p95LatencyMs,
      schemaErrors: report.schemaErrors,
      passed: report.passed,
    }),
  );

  if (!report.passed) {
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
