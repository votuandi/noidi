import { requireAdmin } from "../../lib/auth/session";
import { system, withUser } from "../../lib/db/pool";
import type { Tables } from "../../lib/db/types";
import {
  DEFAULT_CONTENT_MODELS,
  DEFAULT_SUMMARY_MODELS,
  listAvailableAiProviders,
  resolveSummaryLlmConfig,
  type AvailableAiProvider,
  type LlmProviderName,
} from "../../lib/llm/providers";
import {
  listAvailableSpeechProviders,
  type AvailableSpeechProvider,
  type SpeechProviderName,
} from "../../lib/scoring";
import {
  DEFAULT_SPEECH_DAILY_LIMIT_SECONDS,
  defaultSpeechConfig,
  isSpeechProviderName,
  MAX_SPEECH_DAILY_LIMIT_SECONDS,
} from "../../lib/scoring/quota";
import {
  DEFAULT_SPEECH_COLOR_THRESHOLDS,
  normalizeSpeechColorThresholds,
  type SpeechColorThresholds,
} from "../../lib/scoring/thresholds";
import type { BenchmarkCaseResult } from "../tests/summary-benchmark";
import { EFFORTS, MODEL_PATTERN } from "./pipeline/run";
import type { PipelineOptions } from "./pipeline/types";

export type {
  AvailableAiProvider,
  AvailableSpeechProvider,
  SpeechColorThresholds,
  SpeechProviderName,
};

export type ContentEffort = (typeof EFFORTS)[number];

export type AiSettingsSnapshot = {
  source: "db" | "default";
  contentProvider: LlmProviderName;
  contentModel: string;
  contentEffort: ContentEffort;
  summaryProvider: LlmProviderName;
  summaryModel: string;
  speechProvider: SpeechProviderName;
  speechDailyLimitSeconds: number;
  speechColorThresholds: SpeechColorThresholds;
  updatedAt: string | null;
  updatedByEmail: string | null;
};

export type SummaryStats7d = {
  totalGrades: number;
  p95LatencyMs: number | null;
  errorCount: number;
  errorRatePct: number;
};

export type BenchmarkRunRecord = {
  id: string;
  provider: LlmProviderName;
  model: string;
  status: "running" | "completed" | "failed";
  totalCases: number;
  completedCases: number;
  runsPerCase: number;
  avgScore: number | null;
  maxDiff: number | null;
  p95LatencyMs: number | null;
  schemaErrors: number;
  passed: boolean;
  results: BenchmarkCaseResult[] | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
  actorEmail: string | null;
};

export type AiSettingEventRecord = {
  id: string;
  kind: "summary_model" | "content_default" | "speech_settings";
  actorEmail: string | null;
  fromProvider: string | null;
  fromModel: string | null;
  toProvider: string;
  toModel: string;
  benchmarkRunId: string | null;
  createdAt: string;
};

export type AiSettingsPageData = {
  providers: AvailableAiProvider[];
  speechProviders: AvailableSpeechProvider[];
  settings: AiSettingsSnapshot;
  stats7d: SummaryStats7d;
  benchmarkRuns: BenchmarkRunRecord[];
  events: AiSettingEventRecord[];
};

export const STALE_BENCHMARK_MINUTES = 10;

export function isLlmProviderName(value: string): value is LlmProviderName {
  return value === "anthropic" || value === "openai" || value === "gemini" || value === "fake";
}

export function isContentEffort(value: string): value is ContentEffort {
  return (EFFORTS as readonly string[]).includes(value);
}

export function defaultAiSettings(
  env: Record<string, string | undefined> = process.env,
): AiSettingsSnapshot {
  const available = listAvailableAiProviders(env);
  const availableNames = new Set(available.map((p) => p.name));
  const fallbackProvider: LlmProviderName = available[0]?.name ?? "anthropic";

  const rawContentProvider = env.NOIDI_LLM_PROVIDER?.trim().toLowerCase() ?? "";
  const contentProviderAllowed =
    isLlmProviderName(rawContentProvider) &&
    (available.length === 0 || availableNames.has(rawContentProvider));
  const contentProvider: LlmProviderName = contentProviderAllowed
    ? rawContentProvider
    : fallbackProvider;

  const rawContentModel = env.NOIDI_LLM_MODEL?.trim() ?? "";
  const contentModel =
    contentProviderAllowed && MODEL_PATTERN.test(rawContentModel)
      ? rawContentModel
      : DEFAULT_CONTENT_MODELS[contentProvider];

  const rawEffort = env.NOIDI_LLM_EFFORT?.trim().toLowerCase() ?? "";
  const contentEffort: ContentEffort = isContentEffort(rawEffort) ? rawEffort : "medium";

  const rawSummaryProvider = (
    env.NOIDI_SUMMARY_PROVIDER?.trim() ||
    env.NOIDI_LLM_PROVIDER?.trim() ||
    ""
  ).toLowerCase();
  const summaryProviderAllowed =
    isLlmProviderName(rawSummaryProvider) &&
    (available.length === 0 || availableNames.has(rawSummaryProvider));
  const summaryProvider: LlmProviderName = summaryProviderAllowed
    ? rawSummaryProvider
    : fallbackProvider;

  const rawSummaryModel = env.NOIDI_SUMMARY_MODEL?.trim() ?? "";
  const summaryModel =
    summaryProviderAllowed && MODEL_PATTERN.test(rawSummaryModel)
      ? rawSummaryModel
      : DEFAULT_SUMMARY_MODELS[summaryProvider];

  const speechDefaults = defaultSpeechConfig(env);

  return {
    source: "default",
    contentProvider,
    contentModel,
    contentEffort,
    summaryProvider,
    summaryModel,
    speechProvider: speechDefaults.provider,
    speechDailyLimitSeconds: speechDefaults.dailyLimitSeconds,
    speechColorThresholds: {
      default: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.default },
      A2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.A2 },
      B1: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B1 },
      B2: { ...DEFAULT_SPEECH_COLOR_THRESHOLDS.B2 },
    },
    updatedAt: null,
    updatedByEmail: null,
  };
}

export async function getActiveSummaryLlmConfig(
  env: Record<string, string | undefined> = process.env,
): Promise<{ provider: LlmProviderName; model: string } | null> {
  const available = listAvailableAiProviders(env);

  try {
    const row = await system((db) =>
      db.one<Pick<Tables<"ai_setting">, "summary_provider" | "summary_model">>(
        "select summary_provider, summary_model from public.ai_setting where id = 1",
      ),
    );
    if (row && isLlmProviderName(row.summary_provider) && MODEL_PATTERN.test(row.summary_model)) {
      if (available.some((p) => p.name === row.summary_provider)) {
        return {
          provider: row.summary_provider,
          model: row.summary_model,
        };
      }
    }
  } catch {
    // Fallback sang biến môi trường nếu DB chưa sẵn sàng.
  }

  const resolved = resolveSummaryLlmConfig(env);
  if (!("error" in resolved)) {
    return { provider: resolved.provider, model: resolved.model };
  }

  if (available.length > 0) {
    const fallback = defaultAiSettings(env);
    return {
      provider: fallback.summaryProvider,
      model: fallback.summaryModel,
    };
  }

  return null;
}

export async function getActiveContentAiDefaults(
  env: Record<string, string | undefined> = process.env,
): Promise<{
  contentProvider: LlmProviderName;
  contentModel: string;
  contentEffort: ContentEffort;
}> {
  try {
    const row = await system((db) =>
      db.one<Pick<Tables<"ai_setting">, "content_provider" | "content_model" | "content_effort">>(
        "select content_provider, content_model, content_effort from public.ai_setting where id = 1",
      ),
    );
    if (
      row &&
      isLlmProviderName(row.content_provider) &&
      MODEL_PATTERN.test(row.content_model) &&
      isContentEffort(row.content_effort)
    ) {
      return {
        contentProvider: row.content_provider,
        contentModel: row.content_model,
        contentEffort: row.content_effort,
      };
    }
  } catch {
    // Fallback sang mặc định từ env nếu DB chưa sẵn sàng.
  }

  const fallback = defaultAiSettings(env);
  return {
    contentProvider: fallback.contentProvider,
    contentModel: fallback.contentModel,
    contentEffort: fallback.contentEffort,
  };
}

export function applyContentAiDefaults(
  options: PipelineOptions,
  defaults: { contentProvider: string; contentModel: string; contentEffort: string },
): PipelineOptions {
  const matched = options.providers.find(
    (p) => p.name === defaults.contentProvider && p.hasKey,
  );
  if (!matched) return options;

  const nextEffort = options.efforts.includes(defaults.contentEffort)
    ? defaults.contentEffort
    : options.defaultEffort;

  return {
    ...options,
    defaultProvider: defaults.contentProvider,
    defaultEffort: nextEffort,
    providers: options.providers.map((p) =>
      p.name === defaults.contentProvider
        ? { ...p, defaultModel: defaults.contentModel }
        : p,
    ),
  };
}

export async function recordSummaryGradeLog(entry: {
  provider: LlmProviderName;
  model: string;
  status: "ok" | "schema_error" | "timeout" | "upstream_error" | "unavailable";
  latencyMs: number;
  attempts: number;
}): Promise<void> {
  const safeModel = entry.model.trim().slice(0, 120) || "unknown";
  const safeLatency = Math.max(0, Math.round(entry.latencyMs));
  const safeAttempts = Math.min(5, Math.max(1, Math.round(entry.attempts)));

  try {
    await system((db) =>
      db.query(
        `insert into public.summary_grade_log (provider, model, status, latency_ms, attempts)
         values ($1, $2, $3, $4, $5)`,
        [entry.provider, safeModel, entry.status, safeLatency, safeAttempts],
      ),
    );
  } catch {
    // Không làm hỏng lượt chấm tóm tắt của người học nếu log lỗi.
  }
}

export function mapBenchmarkRunRow(
  row: Tables<"summary_benchmark_run">,
  actorEmail: string | null = null,
): BenchmarkRunRecord {
  const provider: LlmProviderName = isLlmProviderName(row.provider) ? row.provider : "anthropic";
  const status: BenchmarkRunRecord["status"] =
    row.status === "running" || row.status === "completed" || row.status === "failed"
      ? row.status
      : "failed";

  return {
    id: row.id,
    provider,
    model: row.model,
    status,
    totalCases: row.total_cases,
    completedCases: row.completed_cases,
    runsPerCase: row.runs_per_case,
    avgScore: row.avg_score === null ? null : Number(row.avg_score),
    maxDiff: row.max_diff === null ? null : Number(row.max_diff),
    p95LatencyMs: row.p95_latency_ms === null ? null : Number(row.p95_latency_ms),
    schemaErrors: row.schema_errors,
    passed: row.passed,
    results: Array.isArray(row.results) ? (row.results as BenchmarkCaseResult[]) : null,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    actorEmail,
  };
}

export function getActivateBlockReason(args: {
  selectedProvider: LlmProviderName;
  selectedModel: string;
  latestRun: BenchmarkRunRecord | null;
  hasKey: boolean;
}): string | null {
  if (!args.hasKey) {
    return "Chưa có khóa API cho nhà cung cấp này.";
  }
  const model = args.selectedModel.trim();
  if (!MODEL_PATTERN.test(model)) {
    return "Tên model không hợp lệ.";
  }
  if (
    !args.latestRun ||
    args.latestRun.provider !== args.selectedProvider ||
    args.latestRun.model !== model
  ) {
    return "Chạy bộ kiểm thử cho model này trước khi bật.";
  }
  if (args.latestRun.status === "running") {
    return "Đang chạy bộ kiểm thử…";
  }
  if (args.latestRun.status !== "completed") {
    return "Chạy bộ kiểm thử cho model này trước khi bật.";
  }
  if (args.latestRun.schemaErrors > 0) {
    return "Có lỗi schema khi chấm.";
  }
  if (args.latestRun.maxDiff === null || args.latestRun.maxDiff > 5) {
    return "Chênh lệch lớn nhất vượt 5 điểm.";
  }
  if (!args.latestRun.passed) {
    return "Chưa đạt ngưỡng kiểm thử.";
  }
  return null;
}

export async function getAiSettingsPageData(
  env: Record<string, string | undefined> = process.env,
): Promise<AiSettingsPageData> {
  const user = await requireAdmin("/admin/settings/ai");
  const providers = listAvailableAiProviders(env);
  const speechProviders = listAvailableSpeechProviders(env);

  const dbData = await withUser(user, async (db) => {
    await db.query(
      `update public.summary_benchmark_run
       set status = 'failed',
           error_message = 'Lượt kiểm thử quá thời gian chờ và đã tự dừng.',
           finished_at = now()
       where status = 'running'
         and started_at < now() - ($1::int * interval '1 minute')`,
      [STALE_BENCHMARK_MINUTES],
    );

    // Chạy tuần tự trên cùng một pg.Client trong transaction withUser để tránh cảnh báo concurrency của pg.
    const settingRow = await db.one<Tables<"ai_setting">>(
      "select * from public.ai_setting where id = 1",
    );
    const statsRow = await db.one<{
      total_grades: number;
      p95_latency_ms: number | null;
      error_count: number;
    }>(
      `select
         count(*)::int as total_grades,
         percentile_disc(0.95) within group (order by latency_ms)::int as p95_latency_ms,
         count(*) filter (where status <> 'ok')::int as error_count
       from public.summary_grade_log
       where created_at >= now() - interval '7 days'`,
    );
    const runRows = await db.query<Tables<"summary_benchmark_run">>(
      "select * from public.summary_benchmark_run order by started_at desc limit 10",
    );
    const eventRows = await db.query<Tables<"ai_setting_event">>(
      "select * from public.ai_setting_event order by created_at desc limit 20",
    );

    return { settingRow, statsRow, runRows, eventRows };
  });

  const userIds = Array.from(
    new Set(
      [
        dbData.settingRow?.updated_by,
        ...dbData.runRows.map((r) => r.actor_id),
        ...dbData.eventRows.map((e) => e.actor_id),
      ].filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  const emailById = new Map<string, string>();
  if (userIds.length > 0) {
    try {
      const users = await system((db) =>
        db.query<{ id: string; email: string }>(
          "select id, email from auth.users where id = any($1::uuid[])",
          [userIds],
        ),
      );
      for (const u of users) {
        emailById.set(u.id, u.email);
      }
    } catch {
      // Không chặn trang cài đặt nếu không tra được email.
    }
  }

  const fallback = defaultAiSettings(env);
  const settings: AiSettingsSnapshot = dbData.settingRow
    ? {
        source: "db",
        contentProvider: isLlmProviderName(dbData.settingRow.content_provider)
          ? dbData.settingRow.content_provider
          : fallback.contentProvider,
        contentModel: dbData.settingRow.content_model,
        contentEffort: isContentEffort(dbData.settingRow.content_effort)
          ? dbData.settingRow.content_effort
          : fallback.contentEffort,
        summaryProvider: isLlmProviderName(dbData.settingRow.summary_provider)
          ? dbData.settingRow.summary_provider
          : fallback.summaryProvider,
        summaryModel: dbData.settingRow.summary_model,
        speechProvider: isSpeechProviderName(dbData.settingRow.speech_provider)
          ? dbData.settingRow.speech_provider
          : fallback.speechProvider,
        speechDailyLimitSeconds:
          typeof dbData.settingRow.speech_daily_limit_seconds === "number" &&
          Number.isInteger(dbData.settingRow.speech_daily_limit_seconds)
            ? Math.min(
                MAX_SPEECH_DAILY_LIMIT_SECONDS,
                Math.max(0, dbData.settingRow.speech_daily_limit_seconds),
              )
            : DEFAULT_SPEECH_DAILY_LIMIT_SECONDS,
        speechColorThresholds: normalizeSpeechColorThresholds(
          dbData.settingRow.speech_color_thresholds,
        ),
        updatedAt: dbData.settingRow.updated_at,
        updatedByEmail: dbData.settingRow.updated_by
          ? (emailById.get(dbData.settingRow.updated_by) ?? null)
          : null,
      }
    : fallback;

  const totalGrades = Number(dbData.statsRow?.total_grades ?? 0);
  const errorCount = Number(dbData.statsRow?.error_count ?? 0);
  const p95LatencyMs =
    dbData.statsRow?.p95_latency_ms === null || dbData.statsRow?.p95_latency_ms === undefined
      ? null
      : Number(dbData.statsRow.p95_latency_ms);
  const errorRatePct =
    totalGrades > 0 ? Math.round((errorCount / totalGrades) * 1000) / 10 : 0;

  const stats7d: SummaryStats7d = {
    totalGrades,
    p95LatencyMs,
    errorCount,
    errorRatePct,
  };

  const benchmarkRuns = dbData.runRows.map((row) =>
    mapBenchmarkRunRow(row, row.actor_id ? (emailById.get(row.actor_id) ?? null) : null),
  );

  const events: AiSettingEventRecord[] = dbData.eventRows.map((row) => ({
    id: row.id,
    kind:
      row.kind === "summary_model"
        ? "summary_model"
        : row.kind === "speech_settings"
          ? "speech_settings"
          : "content_default",
    actorEmail: row.actor_id ? (emailById.get(row.actor_id) ?? null) : null,
    fromProvider: row.from_provider,
    fromModel: row.from_model,
    toProvider: row.to_provider,
    toModel: row.to_model,
    benchmarkRunId: row.benchmark_run_id,
    createdAt: row.created_at,
  }));

  return {
    providers,
    speechProviders,
    settings,
    stats7d,
    benchmarkRuns,
    events,
  };
}
