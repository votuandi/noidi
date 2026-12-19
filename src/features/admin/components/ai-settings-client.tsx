"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Play,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCopy, formatAdminDate } from "@/content/admin";
import {
  activateSummaryModelAction,
  saveContentAiSettingsAction,
  saveSpeechSettingsAction,
  type AiSettingsActionState,
} from "@/app/admin/settings/ai/actions";
import type {
  AiSettingEventRecord,
  AiSettingsPageData,
  AvailableAiProvider,
  AvailableSpeechProvider,
  BenchmarkRunRecord,
  SpeechColorThresholds,
  SpeechProviderName,
  SummaryStats7d,
} from "../ai-settings";
import type { LlmProviderName } from "@/lib/llm/providers";
import type { ThresholdLevelKey } from "@/lib/scoring/thresholds";
import { CLIENT_THRESHOLD_LEVEL_KEYS } from "@/features/scoring/feedback";
import { StateNotice } from "./state-notice";

const copy = adminCopy.aiSettingsPage;
const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
const POLL_INTERVAL_MS = 1500;

const sectionClass = "rounded-3xl border border-ink/10 bg-white p-5 sm:p-8";
const inputClass =
  "w-full min-h-12 rounded-2xl border border-ink/15 bg-white px-4 text-base text-ink focus:border-azure disabled:bg-mist disabled:text-ink-soft";
const INITIAL_ACTION_STATE: AiSettingsActionState = { status: "idle" };

function computeActivateBlockReason(args: {
  selectedProvider: LlmProviderName;
  selectedModel: string;
  latestRun: BenchmarkRunRecord | null;
  hasKey: boolean;
}): string | null {
  if (!args.hasKey) return copy.blockReasons.noKey;
  const model = args.selectedModel.trim();
  if (!MODEL_PATTERN.test(model)) return copy.blockReasons.badModel;
  if (
    !args.latestRun ||
    args.latestRun.provider !== args.selectedProvider ||
    args.latestRun.model !== model
  ) {
    return copy.blockReasons.needBenchmark;
  }
  if (args.latestRun.status === "running") return copy.blockReasons.running;
  if (args.latestRun.status !== "completed") return copy.blockReasons.needBenchmark;
  if (args.latestRun.schemaErrors > 0) return copy.blockReasons.schemaError;
  if (args.latestRun.maxDiff === null || args.latestRun.maxDiff > 5) {
    return copy.blockReasons.highDiff;
  }
  if (!args.latestRun.passed) return copy.blockReasons.notPassed;
  return null;
}

function formatMs(value: number | null): string {
  return value === null ? adminCopy.missing : `${value} ms`;
}

function formatScore(value: number | null | undefined): string {
  return value === null || value === undefined ? adminCopy.missing : String(value);
}

function RunStatusBadge({ run }: { run: BenchmarkRunRecord }) {
  if (run.status === "running") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-warn/10 px-3 py-1 text-sm font-semibold text-warn">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
        {copy.runningBadge}
      </span>
    );
  }
  if (run.status === "completed" && run.passed) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-3 py-1 text-sm font-semibold text-good">
        <CheckCircle2 className="size-4" aria-hidden />
        {copy.passedBadge}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-bad/10 px-3 py-1 text-sm font-semibold text-bad">
      <XCircle className="size-4" aria-hidden />
      {copy.failedBadge}
    </span>
  );
}

function SummaryStatsSection({ stats }: { stats: SummaryStats7d }) {
  const errorRateLabel =
    stats.totalGrades > 0 ? `${stats.errorRatePct}%` : "0%";
  const errorSub =
    stats.totalGrades > 0 ? `(${stats.errorCount} lượt lỗi)` : null;

  return (
    <section className={sectionClass}>
      <h2 className="font-display text-2xl font-bold text-ink">{copy.statsTitle}</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-3">
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.statsGrades}</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink sm:text-4xl">
            {stats.totalGrades}
          </p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.statsP95}</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink sm:text-4xl">
            {formatMs(stats.p95LatencyMs)}
          </p>
        </li>
        <li className="rounded-2xl bg-mist p-5">
          <p className="text-sm text-ink-soft">{copy.statsErrorRate}</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink sm:text-4xl">
            {errorRateLabel}
          </p>
          {errorSub ? <p className="mt-1 text-sm text-ink-soft">{errorSub}</p> : null}
        </li>
      </ul>
      <p className="mt-4 text-sm text-ink-soft">{copy.statsPrivacyNote}</p>
    </section>
  );
}

function ContentAiSection({
  providers,
  initialProvider,
  initialModel,
  initialEffort,
}: {
  providers: AvailableAiProvider[];
  initialProvider: LlmProviderName;
  initialModel: string;
  initialEffort: (typeof EFFORTS)[number];
}) {
  const hasProviders = providers.length > 0;
  const hasMatchingProvider = providers.some((p) => p.name === initialProvider);
  const defaultProvider = hasMatchingProvider
    ? initialProvider
    : (providers[0]?.name ?? initialProvider);
  const defaultModel = hasMatchingProvider
    ? initialModel
    : (providers[0]?.defaultContentModel ?? initialModel);

  const [provider, setProvider] = useState<LlmProviderName>(defaultProvider);
  const [model, setModel] = useState<string>(defaultModel);
  const [effort, setEffort] = useState<(typeof EFFORTS)[number]>(initialEffort);
  const [state, formAction, isPending] = useActionState(
    saveContentAiSettingsAction,
    INITIAL_ACTION_STATE,
  );

  const currentProviderInfo = providers.find((p) => p.name === provider) ?? null;

  function handleProviderChange(nextName: string) {
    const next = providers.find((p) => p.name === nextName);
    if (!next) return;
    setProvider(next.name);
    setModel(next.defaultContentModel);
  }

  return (
    <section className={sectionClass}>
      <h2 className="font-display text-2xl font-bold text-ink">{copy.contentTitle}</h2>
      <p className="mt-2 text-base text-ink-soft">{copy.contentDescription}</p>

      <form action={formAction} className="mt-6 flex flex-col gap-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <label htmlFor="content-provider" className="text-sm font-semibold text-ink">
              {copy.providerLabel}
            </label>
            <select
              id="content-provider"
              name="contentProvider"
              value={provider}
              disabled={!hasProviders || isPending}
              onChange={(e) => handleProviderChange(e.target.value)}
              className={inputClass}
            >
              {hasProviders ? (
                providers.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.label}
                  </option>
                ))
              ) : (
                <option value={provider}>{provider}</option>
              )}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="content-model" className="text-sm font-semibold text-ink">
              {copy.modelLabel}
            </label>
            <input
              id="content-model"
              name="contentModel"
              type="text"
              list="content-model-suggestions"
              value={model}
              disabled={!hasProviders || isPending}
              onChange={(e) => setModel(e.target.value)}
              required
              className={inputClass}
            />
            <datalist id="content-model-suggestions">
              {(currentProviderInfo?.suggestedContentModels ?? []).map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="content-effort" className="text-sm font-semibold text-ink">
              {copy.effortLabel}
            </label>
            <select
              id="content-effort"
              name="contentEffort"
              value={effort}
              disabled={!hasProviders || isPending}
              onChange={(e) => setEffort(e.target.value as (typeof EFFORTS)[number])}
              className={inputClass}
            >
              {EFFORTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            tone="ink"
            disabled={!hasProviders || isPending}
            className="w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                {copy.saving}
              </>
            ) : (
              copy.saveDefault
            )}
          </Button>
          <div aria-live="polite" className="text-sm">
            {state.status === "saved" ? (
              <p className="inline-flex items-center gap-1.5 font-medium text-good">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                {state.message ?? copy.savedContent}
              </p>
            ) : null}
            {state.status === "error" ? (
              <p className="inline-flex items-center gap-1.5 font-medium text-bad" role="alert">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {state.message}
              </p>
            ) : null}
          </div>
        </div>
      </form>
    </section>
  );
}

function BenchmarkResultPanel({ run }: { run: BenchmarkRunRecord }) {
  const progressPct =
    run.totalCases > 0
      ? Math.min(100, Math.round((run.completedCases / run.totalCases) * 100))
      : 0;

  return (
    <div className="mt-6 flex flex-col gap-6 border-t border-ink/10 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold break-words text-ink">
            {run.provider}:{run.model}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
            <Clock className="size-4 shrink-0" aria-hidden />
            {formatAdminDate(run.startedAt)}
          </p>
        </div>
        <RunStatusBadge run={run} />
      </div>

      {run.status === "running" ? (
        <div className="flex flex-col gap-2" aria-live="polite">
          <div className="flex items-center justify-between text-sm text-ink-soft">
            <span>{copy.runningBenchmark}</span>
            <span className="font-semibold tabular-nums text-ink">
              {run.completedCases}/{run.totalCases} bài
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={run.completedCases}
            aria-valuemin={0}
            aria-valuemax={run.totalCases}
            aria-label={`${run.completedCases}/${run.totalCases} bài`}
            className="h-3 w-full overflow-hidden rounded-full bg-mist"
          >
            <div
              className="h-full rounded-full bg-azure transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {run.status === "failed" && run.errorMessage ? (
        <StateNotice tone="error">{run.errorMessage}</StateNotice>
      ) : null}

      {run.status === "completed" ? (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <li className="rounded-2xl bg-mist p-4">
              <p className="text-sm text-ink-soft">{copy.avgScore}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                {formatScore(run.avgScore)}
              </p>
            </li>
            <li className="rounded-2xl bg-mist p-4">
              <p className="text-sm text-ink-soft">{copy.maxDiff}</p>
              <p
                className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${
                  run.maxDiff !== null && run.maxDiff <= 5 ? "text-good" : "text-bad"
                }`}
              >
                {formatScore(run.maxDiff)}
              </p>
            </li>
            <li className="rounded-2xl bg-mist p-4">
              <p className="text-sm text-ink-soft">{copy.p95Latency}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">
                {formatMs(run.p95LatencyMs)}
              </p>
            </li>
            <li className="rounded-2xl bg-mist p-4">
              <p className="text-sm text-ink-soft">{copy.schemaErrors}</p>
              <p
                className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${
                  run.schemaErrors === 0 ? "text-good" : "text-bad"
                }`}
              >
                {run.schemaErrors}
              </p>
            </li>
          </ul>

          {run.results && run.results.length > 0 ? (
            <div className="overflow-hidden rounded-2xl border border-ink/10">
              <div className="border-b border-ink/10 bg-mist/60 px-4 py-3 text-sm font-semibold text-ink">
                {copy.benchmarkCaption}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-160 border-collapse text-left text-sm">
                  <caption className="sr-only">{copy.benchmarkCaption}</caption>
                <thead>
                  <tr className="border-b border-ink/10 bg-mist/40 text-ink-soft">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      {copy.benchmarkColumns.caseId}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {copy.benchmarkColumns.lang}
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      {copy.benchmarkColumns.tier}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {copy.benchmarkColumns.run1}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {copy.benchmarkColumns.run2}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {copy.benchmarkColumns.run3}
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      {copy.benchmarkColumns.diff}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      {copy.benchmarkColumns.schemaErrors}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/10">
                  {run.results.map((item) => (
                    <tr key={item.id} className="hover:bg-mist/30">
                      <td className="px-4 py-2.5 font-medium text-ink">
                        <div>{item.id}</div>
                        <div className="text-xs text-ink-soft">{item.lessonSlug}</div>
                      </td>
                      <td className="px-3 py-2.5 uppercase text-ink-soft">{item.lang}</td>
                      <td className="px-3 py-2.5 text-ink-soft">{item.tier}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                        {formatScore(item.scores[0])}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                        {formatScore(item.scores[1])}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">
                        {formatScore(item.scores[2])}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                          item.diff > 5 ? "text-bad" : "text-ink"
                        }`}
                      >
                        {item.diff}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                          item.schemaErrors > 0 ? "text-bad" : "text-ink-soft"
                        }`}
                      >
                        {item.schemaErrors}
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function SpeechSettingsSection({
  speechProviders,
  initialProvider,
  initialDailyLimitSeconds,
  initialThresholds,
}: {
  speechProviders: AvailableSpeechProvider[];
  initialProvider: SpeechProviderName;
  initialDailyLimitSeconds: number;
  initialThresholds: SpeechColorThresholds;
}) {
  const hasProviders = speechProviders.length > 0;
  const hasMatching = speechProviders.some((p) => p.name === initialProvider);
  const defaultProvider: SpeechProviderName = hasMatching
    ? initialProvider
    : (speechProviders[0]?.name ?? initialProvider);

  const [provider, setProvider] = useState<SpeechProviderName>(defaultProvider);
  const [dailyLimit, setDailyLimit] = useState<string>(String(initialDailyLimitSeconds));
  const [thresholds, setThresholds] = useState<
    Record<ThresholdLevelKey, { good: string; warn: string }>
  >(() => ({
    default: {
      good: String(initialThresholds.default.good),
      warn: String(initialThresholds.default.warn),
    },
    A2: {
      good: String(initialThresholds.A2.good),
      warn: String(initialThresholds.A2.warn),
    },
    B1: {
      good: String(initialThresholds.B1.good),
      warn: String(initialThresholds.B1.warn),
    },
    B2: {
      good: String(initialThresholds.B2.good),
      warn: String(initialThresholds.B2.warn),
    },
  }));
  const [state, formAction, isPending] = useActionState(
    saveSpeechSettingsAction,
    INITIAL_ACTION_STATE,
  );

  function updateThresholdField(
    levelKey: ThresholdLevelKey,
    field: "good" | "warn",
    value: string,
  ) {
    setThresholds((prev) => ({
      ...prev,
      [levelKey]: {
        ...prev[levelKey],
        [field]: value,
      },
    }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <section className={sectionClass}>
      <h2 className="font-display text-2xl font-bold text-ink">{copy.speechTitle}</h2>
      <p className="mt-2 text-sm text-ink-soft">{copy.speechDescription}</p>

      {!hasProviders ? (
        <div className="mt-4">
          <StateNotice tone="info">{copy.speechNoProviders}</StateNotice>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="speech-provider" className="text-sm font-semibold text-ink">
              {copy.speechProviderLabel}
            </label>
            <select
              id="speech-provider"
              name="speechProvider"
              value={provider}
              disabled={!hasProviders || isPending}
              onChange={(e) => setProvider(e.target.value as SpeechProviderName)}
              className={inputClass}
            >
              {hasProviders ? (
                speechProviders.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.label}
                  </option>
                ))
              ) : (
                <option value={provider}>{provider}</option>
              )}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="speech-daily-limit" className="text-sm font-semibold text-ink">
              {copy.speechDailyLimitLabel}
            </label>
            <input
              id="speech-daily-limit"
              name="speechDailyLimitSeconds"
              type="number"
              min={0}
              max={3600}
              step={1}
              value={dailyLimit}
              disabled={!hasProviders || isPending}
              onChange={(e) => setDailyLimit(e.target.value)}
              className={inputClass}
            />
            <p className="text-xs text-ink-soft">{copy.speechDailyLimitHint}</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-ink/10 pt-5">
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-bold text-ink">{copy.speechThresholdsTitle}</h3>
            <p className="text-xs text-ink-soft">{copy.speechThresholdsHint}</p>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-good" aria-hidden />
                {copy.speechThresholdGoodLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-warn" aria-hidden />
                {copy.speechThresholdWarnLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-bad" aria-hidden />
                {copy.speechThresholdBadLegend}
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {CLIENT_THRESHOLD_LEVEL_KEYS.map((levelKey) => {
              const entry = thresholds[levelKey];
              const goodId = `threshold-${levelKey}-good`;
              const warnId = `threshold-${levelKey}-warn`;
              return (
                <div
                  key={levelKey}
                  className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-mist/40 p-4"
                >
                  <p className="text-sm font-bold text-ink">
                    {copy.speechThresholdLevels[levelKey]}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={goodId} className="text-xs font-semibold text-ink">
                        {copy.speechThresholdGoodLabel}
                      </label>
                      <input
                        id={goodId}
                        name={`threshold_${levelKey}_good`}
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={entry.good}
                        disabled={!hasProviders || isPending}
                        onChange={(e) => updateThresholdField(levelKey, "good", e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={warnId} className="text-xs font-semibold text-ink">
                        {copy.speechThresholdWarnLabel}
                      </label>
                      <input
                        id={warnId}
                        name={`threshold_${levelKey}_warn`}
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={entry.warn}
                        disabled={!hasProviders || isPending}
                        onChange={(e) => updateThresholdField(levelKey, "warn", e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="submit"
            tone="blue"
            disabled={!hasProviders || isPending}
            className="w-full min-h-13 active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                {copy.saving}
              </>
            ) : (
              copy.speechSave
            )}
          </Button>
        </div>

        <div aria-live="polite">
          {state.status === "saved" ? (
            <StateNotice tone="info">{state.message ?? copy.speechSaved}</StateNotice>
          ) : null}
          {state.status === "error" && state.message ? (
            <StateNotice tone="error">{state.message}</StateNotice>
          ) : null}
        </div>
      </form>
    </section>
  );
}

function HistorySection({
  events,
  runs,
  selectedRunId,
  onSelectRun,
}: {
  events: AiSettingEventRecord[];
  runs: BenchmarkRunRecord[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
}) {
  return (
    <section className={sectionClass}>
      <div className="flex flex-col gap-8">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
            <History className="size-5 shrink-0 text-ink-soft" aria-hidden />
            {copy.historyTitle}
          </h2>
          {events.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">{copy.emptyHistory}</p>
          ) : (
            <ul className="mt-4 divide-y divide-ink/10 rounded-2xl border border-ink/10">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      <span className="mr-2 rounded-full bg-mist px-2.5 py-0.5 text-xs font-semibold text-ink-soft">
                        {ev.kind === "summary_model"
                          ? copy.eventKindSummary
                          : ev.kind === "speech_settings"
                            ? copy.eventKindSpeech
                            : copy.eventKindContent}
                      </span>
                      <span className="break-words">
                        {ev.fromProvider && ev.fromModel
                          ? `${ev.fromProvider}:${ev.fromModel} → `
                          : ""}
                        {ev.toProvider}:{ev.toModel}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {ev.actorEmail ?? adminCopy.review.unknownActor}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs tabular-nums text-ink-soft">
                    {formatAdminDate(ev.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-display text-xl font-bold text-ink">
            {copy.benchmarkHistoryTitle}
          </h3>
          {runs.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">{copy.emptyBenchmarkHistory}</p>
          ) : (
            <ul className="mt-4 divide-y divide-ink/10 rounded-2xl border border-ink/10">
              {runs.map((run) => {
                const isSelected = run.id === selectedRunId;
                return (
                  <li
                    key={run.id}
                    className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                      isSelected ? "bg-mist/50" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold break-words text-ink">
                          {run.provider}:{run.model}
                        </span>
                        <RunStatusBadge run={run} />
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-ink-soft">
                        {formatAdminDate(run.startedAt)}
                        {run.status === "completed"
                          ? ` · TB ${formatScore(run.avgScore)} · Lệch tối đa ${formatScore(run.maxDiff)} · p95 ${formatMs(run.p95LatencyMs)} · Lỗi schema ${run.schemaErrors}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectRun(run.id)}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-white px-4 text-sm font-semibold text-ink transition hover:bg-mist"
                    >
                      {isSelected ? copy.viewingDetails : copy.viewDetails}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export function AiSettingsClient({
  initialData,
}: {
  initialData: AiSettingsPageData;
}) {
  const { providers, settings, stats7d, events } = initialData;
  const hasProviders = providers.length > 0;

  const hasMatchingSummaryProvider = providers.some(
    (p) => p.name === settings.summaryProvider,
  );
  const initialSummaryProvider = hasMatchingSummaryProvider
    ? settings.summaryProvider
    : (providers[0]?.name ?? settings.summaryProvider);
  const initialSummaryModel = hasMatchingSummaryProvider
    ? settings.summaryModel
    : (providers[0]?.defaultSummaryModel ?? settings.summaryModel);

  const [summaryProvider, setSummaryProvider] = useState<LlmProviderName>(
    initialSummaryProvider,
  );
  const [summaryModel, setSummaryModel] = useState<string>(initialSummaryModel);
  const [runs, setRuns] = useState<BenchmarkRunRecord[]>(initialData.benchmarkRuns);
  const [runningRunId, setRunningRunId] = useState<string | null>(
    initialData.benchmarkRuns.find((r) => r.status === "running")?.id ?? null,
  );
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialData.benchmarkRuns[0]?.id ?? null,
  );
  const [startingBenchmark, setStartingBenchmark] = useState(false);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);

  const [activateState, activateAction, isActivating] = useActionState(
    activateSummaryModelAction,
    INITIAL_ACTION_STATE,
  );

  useEffect(() => {
    if (!runningRunId) return;
    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/admin/ai-settings/benchmark?runId=${encodeURIComponent(runningRunId)}`,
          { cache: "no-store" },
        );
        if (cancelled) return;
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          window.clearInterval(timer);
          setRunningRunId(null);
          setBenchmarkError(
            res.status === 404
              ? "Không tìm thấy lượt kiểm thử đang chạy. Hãy tải lại trang."
              : "Phiên đăng nhập hoặc quyền quản trị không còn hợp lệ. Hãy tải lại trang.",
          );
          return;
        }
        if (!res.ok) return;
        const payload = (await res.json()) as { run?: BenchmarkRunRecord };
        if (!payload.run || cancelled) return;
        const updated = payload.run;
        setRuns((prev) => {
          const exists = prev.some((r) => r.id === updated.id);
          return exists
            ? prev.map((r) => (r.id === updated.id ? updated : r))
            : [updated, ...prev];
        });
        if (updated.status !== "running") {
          setRunningRunId(null);
        }
      } catch {
        // Giữ lượt polling tiếp theo nếu lỗi mạng tạm thời.
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [runningRunId]);

  const currentSummaryProviderInfo =
    providers.find((p) => p.name === summaryProvider) ?? null;

  const matchingLatestRun =
    runs.find(
      (r) => r.provider === summaryProvider && r.model === summaryModel.trim(),
    ) ?? null;

  const displayedRun =
    runs.find((r) => r.id === selectedRunId) ??
    matchingLatestRun ??
    runs[0] ??
    null;

  const activateBlockReason = computeActivateBlockReason({
    selectedProvider: summaryProvider,
    selectedModel: summaryModel,
    latestRun: matchingLatestRun,
    hasKey: currentSummaryProviderInfo !== null,
  });

  function handleSummaryProviderChange(nextName: string) {
    const next = providers.find((p) => p.name === nextName);
    if (!next) return;
    setSummaryProvider(next.name);
    setSummaryModel(next.defaultSummaryModel);
    setBenchmarkError(null);
  }

  async function handleRunBenchmark() {
    if (!hasProviders || startingBenchmark || runningRunId) return;
    setStartingBenchmark(true);
    setBenchmarkError(null);
    try {
      const res = await fetch("/api/admin/ai-settings/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: summaryProvider,
          model: summaryModel.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: BenchmarkRunRecord;
        runId?: string;
        message?: string;
      };
      if (!res.ok) {
        setBenchmarkError(
          data.message ?? "Không thể bắt đầu bộ kiểm thử. Kiểm tra lại cấu hình rồi thử lại.",
        );
        if (res.status === 409 && data.runId) {
          const conflictRunId = data.runId;
          setSelectedRunId(conflictRunId);
          if (!runs.some((r) => r.id === conflictRunId)) {
            try {
              const existingRes = await fetch(
                `/api/admin/ai-settings/benchmark?runId=${encodeURIComponent(conflictRunId)}`,
                { cache: "no-store" },
              );
              if (existingRes.ok) {
                const existingData = (await existingRes.json()) as {
                  run?: BenchmarkRunRecord;
                };
                if (existingData.run) {
                  const loaded = existingData.run;
                  setRuns((prev) =>
                    [loaded, ...prev.filter((r) => r.id !== loaded.id)].slice(0, 10),
                  );
                  if (loaded.status === "running") {
                    setRunningRunId(loaded.id);
                  }
                }
              }
            } catch {
              // Bỏ qua nếu không nạp được chi tiết lượt đang chạy.
            }
          } else {
            const existing = runs.find((r) => r.id === conflictRunId);
            if (existing?.status === "running") {
              setRunningRunId(existing.id);
            }
          }
        }
        return;
      }
      if (data.run) {
        const created = data.run;
        setRuns((prev) => [created, ...prev.filter((r) => r.id !== created.id)].slice(0, 10));
        setSelectedRunId(created.id);
        if (created.status === "running") {
          setRunningRunId(created.id);
        }
      }
    } catch {
      setBenchmarkError("Không kết nối được máy chủ để chạy bộ kiểm thử.");
    } finally {
      setStartingBenchmark(false);
    }
  }

  return (
    <div className="flex flex-col gap-10">
      {!hasProviders ? (
        <StateNotice tone="error">{copy.noProviders}</StateNotice>
      ) : null}

      <SummaryStatsSection stats={stats7d} />

      <ContentAiSection
        providers={providers}
        initialProvider={settings.contentProvider}
        initialModel={settings.contentModel}
        initialEffort={settings.contentEffort}
      />

      <section className={sectionClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              {copy.summaryTitle}
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              {copy.activeModelLabel}:{" "}
              <span className="rounded-full bg-mist px-3 py-1 font-semibold text-ink">
                {settings.summaryProvider}:{settings.summaryModel}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="summary-provider" className="text-sm font-semibold text-ink">
              {copy.providerLabel}
            </label>
            <select
              id="summary-provider"
              value={summaryProvider}
              disabled={!hasProviders || Boolean(runningRunId)}
              onChange={(e) => handleSummaryProviderChange(e.target.value)}
              className={inputClass}
            >
              {hasProviders ? (
                providers.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.label}
                  </option>
                ))
              ) : (
                <option value={summaryProvider}>{summaryProvider}</option>
              )}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="summary-model" className="text-sm font-semibold text-ink">
              {copy.modelLabel}
            </label>
            <input
              id="summary-model"
              type="text"
              list="summary-model-suggestions"
              value={summaryModel}
              disabled={!hasProviders || Boolean(runningRunId)}
              onChange={(e) => setSummaryModel(e.target.value)}
              className={inputClass}
            />
            <datalist id="summary-model-suggestions">
              {(currentSummaryProviderInfo?.suggestedSummaryModels ?? []).map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            tone="outlineInk"
            disabled={!hasProviders || startingBenchmark || Boolean(runningRunId)}
            onClick={handleRunBenchmark}
            className="w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
          >
            {startingBenchmark || runningRunId ? (
              <>
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                {copy.runningBenchmark}
              </>
            ) : (
              <>
                <Play className="size-4" aria-hidden />
                {copy.runBenchmark}
              </>
            )}
          </Button>

          <form action={activateAction} className="w-full sm:w-auto">
            <input type="hidden" name="summaryProvider" value={summaryProvider} />
            <input type="hidden" name="summaryModel" value={summaryModel.trim()} />
            <input
              type="hidden"
              name="benchmarkRunId"
              value={matchingLatestRun?.id ?? ""}
            />
            <Button
              type="submit"
              tone="blue"
              disabled={
                !hasProviders ||
                isActivating ||
                Boolean(runningRunId) ||
                activateBlockReason !== null
              }
              className="w-full active:scale-[0.98] motion-reduce:active:scale-100 sm:w-auto"
            >
              {isActivating ? (
                <>
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                  {copy.applying}
                </>
              ) : (
                copy.useThisModel
              )}
            </Button>
          </form>
        </div>

        <div className="mt-3 flex flex-col gap-2 text-sm" aria-live="polite">
          {benchmarkError ? (
            <p className="inline-flex items-center gap-1.5 font-medium text-bad" role="alert">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {benchmarkError}
            </p>
          ) : null}

          {activateBlockReason && hasProviders ? (
            <p className="text-ink-soft" role="status">
              {activateBlockReason}
            </p>
          ) : null}

          {activateState.status === "saved" ? (
            <p className="inline-flex items-center gap-1.5 font-medium text-good" role="status">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              {activateState.message ?? copy.savedSummary}
            </p>
          ) : null}

          {activateState.status === "error" ? (
            <p className="inline-flex items-center gap-1.5 font-medium text-bad" role="alert">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {activateState.message}
            </p>
          ) : null}
        </div>

        {displayedRun ? <BenchmarkResultPanel run={displayedRun} /> : null}
      </section>

      <SpeechSettingsSection
        speechProviders={initialData.speechProviders}
        initialProvider={settings.speechProvider}
        initialDailyLimitSeconds={settings.speechDailyLimitSeconds}
        initialThresholds={settings.speechColorThresholds}
      />

      <HistorySection
        events={events}
        runs={runs}
        selectedRunId={displayedRun?.id ?? null}
        onSelectRun={(id) => setSelectedRunId(id)}
      />
    </div>
  );
}
