import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PipelineOptions } from "./pipeline/types";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  withUser: vi.fn(),
  system: vi.fn(),
}));

vi.mock("../../lib/auth/session", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("../../lib/db/pool", () => ({
  withUser: mocks.withUser,
  system: mocks.system,
}));

import {
  applyContentAiDefaults,
  defaultAiSettings,
  getActivateBlockReason,
  getActiveContentAiDefaults,
  getActiveSummaryLlmConfig,
  getAiSettingsPageData,
  recordSummaryGradeLog,
  type BenchmarkRunRecord,
} from "./ai-settings";

const BASE_RUN: BenchmarkRunRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  provider: "openai",
  model: "gpt-4.1-mini",
  status: "completed",
  totalCases: 20,
  completedCases: 20,
  runsPerCase: 3,
  avgScore: 78.4,
  maxDiff: 2.5,
  p95LatencyMs: 920,
  schemaErrors: 0,
  passed: true,
  results: [],
  errorMessage: null,
  startedAt: "2026-12-18T10:00:00.000Z",
  finishedAt: "2026-12-18T10:01:00.000Z",
  actorEmail: "admin@noidi.vn",
};

describe("defaultAiSettings", () => {
  it("falls back to env values and defaults when ai_setting table is empty", () => {
    const snap = defaultAiSettings({
      NOIDI_LLM_PROVIDER: "openai",
      NOIDI_LLM_MODEL: "gpt-6.1-sol",
      NOIDI_LLM_EFFORT: "high",
      NOIDI_SUMMARY_PROVIDER: "gemini",
      NOIDI_SUMMARY_MODEL: "gemini-2.5-flash",
      OPENAI_API_KEY: "sk-1",
      GEMINI_API_KEY: "gm-1",
    });

    expect(snap).toEqual({
      source: "default",
      contentProvider: "openai",
      contentModel: "gpt-6.1-sol",
      contentEffort: "high",
      summaryProvider: "gemini",
      summaryModel: "gemini-2.5-flash",
      speechProvider: "azure",
      speechDailyLimitSeconds: 300,
      speechColorThresholds: {
        default: { good: 80, warn: 60 },
        A2: { good: 70, warn: 50 },
        B1: { good: 80, warn: 60 },
        B2: { good: 80, warn: 60 },
      },
      updatedAt: null,
      updatedByEmail: null,
    });
  });

  it("picks first available provider when no env provider is specified", () => {
    const snap = defaultAiSettings({ GEMINI_API_KEY: "gm-1" });
    expect(snap.contentProvider).toBe("gemini");
    expect(snap.summaryProvider).toBe("gemini");
    expect(snap.contentEffort).toBe("medium");
  });

  it("ignores env provider/model without API key and pairs fallback provider with its own default model", () => {
    const snap = defaultAiSettings({
      NOIDI_LLM_PROVIDER: "anthropic",
      NOIDI_LLM_MODEL: "claude-opus-5-5",
      NOIDI_SUMMARY_PROVIDER: "anthropic",
      NOIDI_SUMMARY_MODEL: "claude-sonnet-4-5",
      OPENAI_API_KEY: "sk-open-1",
    });
    expect(snap.contentProvider).toBe("openai");
    expect(snap.contentModel).toBe("gpt-6.1-sol");
    expect(snap.summaryProvider).toBe("openai");
    expect(snap.summaryModel).toBe("gpt-4.1-mini");
  });
});

describe("applyContentAiDefaults", () => {
  const options: PipelineOptions = {
    defaultProvider: "anthropic",
    defaultEffort: "medium",
    efforts: ["low", "medium", "high"],
    providers: [
      { name: "anthropic", label: "Anthropic", defaultModel: "claude-opus-5-5", hasKey: true },
      { name: "openai", label: "OpenAI", defaultModel: "gpt-6.1-sol", hasKey: true },
      { name: "gemini", label: "Gemini", defaultModel: "gemini-3.5-flash", hasKey: false },
    ],
    focus: [],
  };

  it("overlays provider, model, and effort when provider has key", () => {
    const next = applyContentAiDefaults(options, {
      contentProvider: "openai",
      contentModel: "gpt-4.1",
      contentEffort: "high",
    });

    expect(next.defaultProvider).toBe("openai");
    expect(next.defaultEffort).toBe("high");
    expect(next.providers.find((p) => p.name === "openai")?.defaultModel).toBe("gpt-4.1");
    expect(next.providers.find((p) => p.name === "anthropic")?.defaultModel).toBe("claude-opus-5-5");
  });

  it("returns original options when target provider does not have key", () => {
    const next = applyContentAiDefaults(options, {
      contentProvider: "gemini",
      contentModel: "gemini-2.5-pro",
      contentEffort: "high",
    });
    expect(next).toBe(options);
  });
});

describe("getActivateBlockReason", () => {
  it("returns null when benchmark passed for matching provider and model", () => {
    expect(
      getActivateBlockReason({
        selectedProvider: "openai",
        selectedModel: "gpt-4.1-mini",
        latestRun: BASE_RUN,
        hasKey: true,
      }),
    ).toBeNull();
  });

  it("blocks when missing run, model mismatch, schema error, or maxDiff > 5", () => {
    expect(
      getActivateBlockReason({
        selectedProvider: "openai",
        selectedModel: "gpt-4.1-mini",
        latestRun: null,
        hasKey: true,
      }),
    ).toContain("Chạy bộ kiểm thử");

    expect(
      getActivateBlockReason({
        selectedProvider: "openai",
        selectedModel: "gpt-4.1",
        latestRun: BASE_RUN,
        hasKey: true,
      }),
    ).toContain("Chạy bộ kiểm thử");

    expect(
      getActivateBlockReason({
        selectedProvider: "openai",
        selectedModel: "gpt-4.1-mini",
        latestRun: { ...BASE_RUN, schemaErrors: 1, passed: false },
        hasKey: true,
      }),
    ).toContain("schema");

    expect(
      getActivateBlockReason({
        selectedProvider: "openai",
        selectedModel: "gpt-4.1-mini",
        latestRun: { ...BASE_RUN, maxDiff: 6.2, passed: false },
        hasKey: true,
      }),
    ).toContain("5 điểm");
  });
});

describe("DB-backed DAL functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getActiveSummaryLlmConfig uses DB setting when key exists, else falls back to env", async () => {
    mocks.system.mockImplementationOnce(async (fn) =>
      fn({
        one: vi.fn().mockResolvedValue({
          summary_provider: "openai",
          summary_model: "gpt-4.1-mini",
        }),
      }),
    );

    const fromDb = await getActiveSummaryLlmConfig({ OPENAI_API_KEY: "sk-1" });
    expect(fromDb).toEqual({ provider: "openai", model: "gpt-4.1-mini" });

    // Key missing for DB provider -> falls back to env
    mocks.system.mockImplementationOnce(async (fn) =>
      fn({
        one: vi.fn().mockResolvedValue({
          summary_provider: "openai",
          summary_model: "gpt-4.1-mini",
        }),
      }),
    );
    const fallback = await getActiveSummaryLlmConfig({
      ANTHROPIC_API_KEY: "sk-ant-1",
      NOIDI_SUMMARY_PROVIDER: "anthropic",
    });
    expect(fallback).toEqual({ provider: "anthropic", model: "claude-sonnet-4-5" });

    // Empty ai_setting + only OPENAI_API_KEY (no NOIDI_SUMMARY_PROVIDER) -> matches defaultAiSettings
    mocks.system.mockImplementationOnce(async (fn) =>
      fn({ one: vi.fn().mockResolvedValue(null) }),
    );
    const onlyOpenAi = await getActiveSummaryLlmConfig({ OPENAI_API_KEY: "sk-open-1" });
    expect(onlyOpenAi).toEqual({ provider: "openai", model: "gpt-4.1-mini" });

    // Empty ai_setting + only NOIDI_LLM_FAKE=1 -> matches defaultAiSettings
    mocks.system.mockImplementationOnce(async (fn) =>
      fn({ one: vi.fn().mockResolvedValue(null) }),
    );
    const onlyFake = await getActiveSummaryLlmConfig({ NOIDI_LLM_FAKE: "1" });
    expect(onlyFake).toEqual({ provider: "fake", model: "fake" });
  });

  it("getActiveContentAiDefaults falls back cleanly when DB throws", async () => {
    mocks.system.mockRejectedValueOnce(new Error("db down"));
    const res = await getActiveContentAiDefaults({
      NOIDI_LLM_PROVIDER: "openai",
      NOIDI_LLM_MODEL: "gpt-6.1-sol",
      NOIDI_LLM_EFFORT: "low",
    });
    expect(res).toEqual({
      contentProvider: "openai",
      contentModel: "gpt-6.1-sol",
      contentEffort: "low",
    });
  });

  it("recordSummaryGradeLog swallows DB errors without throwing", async () => {
    mocks.system.mockRejectedValueOnce(new Error("insert failed"));
    await expect(
      recordSummaryGradeLog({
        provider: "openai",
        model: "gpt-4.1-mini",
        status: "ok",
        latencyMs: 420.6,
        attempts: 1,
      }),
    ).resolves.toBeUndefined();
  });

  it("getAiSettingsPageData requires admin and returns default snapshot when ai_setting is empty", async () => {
    mocks.requireAdmin.mockResolvedValue({
      id: "admin-1",
      email: "admin@noidi.vn",
      isAdmin: true,
    });

    const queryMock = vi
      .fn()
      .mockResolvedValueOnce([]) // stale update
      .mockResolvedValueOnce([]) // benchmark runs
      .mockResolvedValueOnce([]); // events
    const oneMock = vi
      .fn()
      .mockResolvedValueOnce(null) // ai_setting empty
      .mockResolvedValueOnce({ total_grades: 10, p95_latency_ms: 850, error_count: 1 });

    mocks.withUser.mockImplementationOnce(async (_user, fn) =>
      fn({ query: queryMock, one: oneMock }),
    );

    const data = await getAiSettingsPageData({
      ANTHROPIC_API_KEY: "sk-ant-1",
      NOIDI_SPEECH_FAKE: "1",
    });

    expect(mocks.requireAdmin).toHaveBeenCalledWith("/admin/settings/ai");
    expect(data.settings.source).toBe("default");
    expect(data.settings.speechProvider).toBe("fake");
    expect(data.settings.speechDailyLimitSeconds).toBe(300);
    expect(data.speechProviders.map((p) => p.name)).toEqual(["fake"]);
    expect(data.stats7d).toEqual({
      totalGrades: 10,
      p95LatencyMs: 850,
      errorCount: 1,
      errorRatePct: 10,
    });
    expect(data.providers.map((p) => p.name)).toEqual(["anthropic"]);
  });
});
