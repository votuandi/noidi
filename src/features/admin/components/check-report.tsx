import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { adminCopy } from "@/content/admin";
import type { Report } from "../pipeline/types";

export function CheckReport({ report }: { report: Report }) {
  const copy = adminCopy.scriptTab;
  const metric = (key: string) => typeof report.metrics[key] === "number" ? report.metrics[key] as number : null;
  const value = (key: string, unit = "", factor = 1, decimals?: number) => { const n = metric(key); return n === null ? adminCopy.missing : `${decimals === undefined ? n * factor : (n * factor).toFixed(decimals)}${unit}`; };
  const metrics = [
    [copy.words, value("word_count"), ""], [copy.longest, value("longest_sentence_words", copy.wordUnit), "sentence-length"],
    [copy.rare, value("rare_ratio", "%", 100, 1), "rare-words"], [copy.wpm, value("target_wpm", copy.wpmUnit), "wpm"],
    [copy.duration, value("estimated_duration_ms", copy.seconds, 0.001, 1), "duration"],
  ];
  return <section className="flex flex-col gap-4"><div><h2 className="font-display text-2xl font-bold text-ink">{copy.report}</h2><p className="text-sm text-ink-soft">{adminCopy.pipeline.counts(report.errors, report.warnings)}</p></div>
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">{metrics.map(([label, amount, code]) => {
      const warning = report.issues.some((issue) => issue.level === "warning" && issue.code === code);
      return <div key={label} className={`rounded-2xl bg-mist p-4 ${warning ? "border border-warn/40" : ""}`}><dt className="flex items-center gap-1.5 text-sm text-ink-soft">{label}{warning ? <><TriangleAlert className="size-4 shrink-0 text-warn" aria-hidden /><span className="sr-only">{copy.over}</span></> : null}</dt><dd className="mt-1.5 font-display text-2xl font-bold text-ink">{amount}</dd></div>;
    })}</dl>
    {report.issues.length ? <ul className="flex flex-col gap-2">{report.issues.map((issue, i) => <li key={i} className="flex gap-2 text-sm text-ink">{issue.level === "error" ? <CircleX aria-hidden className="size-5 shrink-0 text-bad" /> : <TriangleAlert aria-hidden className="size-5 shrink-0 text-warn" />}<span>{issue.level === "error" ? copy.error : copy.warning}{issue.message}</span></li>)}</ul> : <p className="flex items-center gap-2 text-base text-ink"><CircleCheck aria-hidden className="size-5 text-good" />{copy.passed}</p>}
  </section>;
}
