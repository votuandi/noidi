import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { adminCopy, formatAdminDate } from "@/content/admin";
import type { RunEntry } from "../pipeline/types";

const labels: Record<string, string> = { anthropic: "Claude (Anthropic)", openai: "OpenAI", gemini: "Gemini", azure: "Azure Speech", fake: "Giả lập (test)" };
export function RunHistory({ history }: { history: RunEntry[] }) {
  return <section><h2 className="font-display text-2xl font-bold text-ink">{adminCopy.pipeline.history}</h2>
    {!history.length ? <p className="mt-4 text-base text-ink-soft">{adminCopy.pipeline.emptyHistory}</p> : <ol className="mt-4 flex flex-col gap-3">{history.slice(0, 10).map((run, i) => {
      const Icon = run.result === "ok" ? CircleCheck : run.result === "failed" ? CircleX : TriangleAlert;
      return <li key={`${run.runId}-${i}`} className="rounded-2xl border border-ink/10 p-4"><div className="flex flex-wrap items-center gap-2"><Icon aria-hidden className={`size-5 ${run.result === "ok" ? "text-good" : run.result === "failed" ? "text-bad" : "text-warn"}`} /><span className="font-semibold">{adminCopy.pipeline.results[run.result]}</span><time className="text-sm text-ink-soft" dateTime={run.startedAt}>{formatAdminDate(run.startedAt)}</time></div>
        <p className="mt-1.5 text-sm break-words text-ink-soft">{labels[run.provider] ?? run.provider}{run.kind !== "audio" ? <>{adminCopy.separator}{run.model}{adminCopy.separator}effort {run.effort}{run.kind === "script" && typeof run.errors === "number" && typeof run.warnings === "number" ? `${adminCopy.separator}${adminCopy.pipeline.counts(run.errors, run.warnings)}` : ""}</> : <>{adminCopy.separator}{Object.entries(run.voices).map(([speaker, voice]) => `${speaker}: ${voice}`).join(", ")}{adminCopy.separator}nghỉ {run.turnPauseMs} ms{adminCopy.separator}tốc độ {adminCopy.audioTab.rateOption(run.ratePct)}{typeof run.durationMs === "number" && typeof run.wpm === "number" && typeof run.warnings === "number" ? `${adminCopy.separator}${(run.durationMs / 1000).toFixed(1).replace(".", ",")} giây${adminCopy.separator}${run.wpm} từ/phút${adminCopy.separator}${run.warnings} cảnh báo` : ""}</>}{run.source === "cli" ? adminCopy.pipeline.terminal : ""}{run.kind === "annotate" ? run.overwriteManual ? `${adminCopy.separator}${adminCopy.pipeline.overwroteManual}` : "" : run.force ? adminCopy.pipeline.forced : ""}{run.kind === "annotate" && run.review !== null ? `${adminCopy.separator}${adminCopy.pipeline.reviewCount(run.review)}` : ""}{run.kind !== "audio" && run.inputTokens !== null && run.outputTokens !== null ? `${adminCopy.separator}${adminCopy.pipeline.tokens(run.inputTokens, run.outputTokens)}` : ""}</p>
        {run.message ? <p className="mt-1.5 text-sm break-words text-bad">{run.message}</p> : null}
      </li>;
    })}</ol>}
  </section>;
}
