import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  withUser: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("../../../../lib/auth/session", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("../../../../lib/db/pool", () => ({
  withUser: mocks.withUser,
}));

import {
  activateSummaryModelAction,
  saveContentAiSettingsAction,
  saveSpeechSettingsAction,
} from "./actions";

const RUN_ID = "11111111-1111-4111-8111-111111111111";

const origOpenAiKey = process.env.OPENAI_API_KEY;
const origAnthropicKey = process.env.ANTHROPIC_API_KEY;
const origAzureKey = process.env.AZURE_SPEECH_KEY;
const origAzureRegion = process.env.AZURE_SPEECH_REGION;
const origSpeechFake = process.env.NOIDI_SPEECH_FAKE;

function makeForm(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    fd.set(k, v);
  }
  return fd;
}

beforeEach(() => {
  vi.resetAllMocks();
  process.env.OPENAI_API_KEY = "sk-open-1";
  process.env.ANTHROPIC_API_KEY = "sk-ant-1";

  mocks.requireAdmin.mockResolvedValue({
    id: "admin-1",
    email: "admin@noidi.vn",
    isAdmin: true,
  });
  mocks.withUser.mockImplementation(
    async (_user: unknown, fn: (db: { one: typeof mocks.one; query: typeof mocks.query }) => unknown) =>
      fn({ one: mocks.one, query: mocks.query }),
  );
  mocks.query.mockResolvedValue([]);
});

afterEach(() => {
  if (origOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = origOpenAiKey;
  if (origAnthropicKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = origAnthropicKey;
  if (origAzureKey === undefined) delete process.env.AZURE_SPEECH_KEY;
  else process.env.AZURE_SPEECH_KEY = origAzureKey;
  if (origAzureRegion === undefined) delete process.env.AZURE_SPEECH_REGION;
  else process.env.AZURE_SPEECH_REGION = origAzureRegion;
  if (origSpeechFake === undefined) delete process.env.NOIDI_SPEECH_FAKE;
  else process.env.NOIDI_SPEECH_FAKE = origSpeechFake;
});

describe("saveContentAiSettingsAction", () => {
  it("propagates requireAdmin redirect for non-admin callers", async () => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(
      saveContentAiSettingsAction(
        { status: "idle" },
        makeForm({
          contentProvider: "openai",
          contentModel: "gpt-6.1-sol",
          contentEffort: "high",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
  });

  it("rejects provider without key, invalid model, or invalid effort", async () => {
    const noKey = await saveContentAiSettingsAction(
      { status: "idle" },
      makeForm({
        contentProvider: "gemini",
        contentModel: "gemini-3.5-flash",
        contentEffort: "medium",
      }),
    );
    expect(noKey.status).toBe("error");

    const badModel = await saveContentAiSettingsAction(
      { status: "idle" },
      makeForm({
        contentProvider: "openai",
        contentModel: "bad model!!",
        contentEffort: "medium",
      }),
    );
    expect(badModel.status).toBe("error");

    const badEffort = await saveContentAiSettingsAction(
      { status: "idle" },
      makeForm({
        contentProvider: "openai",
        contentModel: "gpt-6.1-sol",
        contentEffort: "extreme",
      }),
    );
    expect(badEffort.status).toBe("error");
    expect(mocks.withUser).not.toHaveBeenCalled();
  });

  it("upserts ai_setting, logs content_default event, and revalidates /admin layout", async () => {
    mocks.one.mockResolvedValueOnce(null);

    const res = await saveContentAiSettingsAction(
      { status: "idle" },
      makeForm({
        contentProvider: "openai",
        contentModel: "gpt-6.1-sol",
        contentEffort: "high",
      }),
    );

    expect(res).toEqual({
      status: "saved",
      message: "Đã lưu cài đặt sinh nội dung.",
    });
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(String(mocks.query.mock.calls[0][0])).toContain("insert into public.ai_setting");
    expect(String(mocks.query.mock.calls[1][0])).toContain("insert into public.ai_setting_event");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });
});

describe("activateSummaryModelAction", () => {
  it("propagates requireAdmin redirect for non-admin callers", async () => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(
      activateSummaryModelAction(
        { status: "idle" },
        makeForm({
          summaryProvider: "openai",
          summaryModel: "gpt-4.1-mini",
          benchmarkRunId: RUN_ID,
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
  });

  it("rejects invalid UUID format without querying DB", async () => {
    const res = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: "not-a-valid-uuid",
      }),
    );
    expect(res.status).toBe("error");
    expect(mocks.withUser).not.toHaveBeenCalled();
  });

  it("blocks activation when benchmark is missing, failed, running, mismatched, or not passed", async () => {
    // 0. Missing benchmark (null)
    mocks.one.mockResolvedValueOnce(null);
    const missingRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(missingRes.status).toBe("error");
    expect(mocks.query).not.toHaveBeenCalled();

    // 0b. Failed benchmark
    mocks.one.mockResolvedValueOnce({
      id: RUN_ID,
      provider: "openai",
      model: "gpt-4.1-mini",
      status: "failed",
      passed: false,
      max_diff: null,
      schema_errors: 0,
    });
    const failedRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(failedRes.status).toBe("error");
    expect(mocks.query).not.toHaveBeenCalled();

    // 1. Running benchmark
    mocks.one.mockResolvedValueOnce({
      id: RUN_ID,
      provider: "openai",
      model: "gpt-4.1-mini",
      status: "running",
      passed: false,
      max_diff: null,
      schema_errors: 0,
    });
    const runningRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(runningRes.status).toBe("error");
    expect(mocks.query).not.toHaveBeenCalled();

    // 2. Model mismatch
    mocks.one.mockResolvedValueOnce({
      id: RUN_ID,
      provider: "openai",
      model: "gpt-4.1",
      status: "completed",
      passed: true,
      max_diff: 1.5,
      schema_errors: 0,
    });
    const mismatchRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(mismatchRes.status).toBe("error");

    // 3. max_diff > 5
    mocks.one.mockResolvedValueOnce({
      id: RUN_ID,
      provider: "openai",
      model: "gpt-4.1-mini",
      status: "completed",
      passed: false,
      max_diff: 6.5,
      schema_errors: 0,
    });
    const diffRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(diffRes.status).toBe("error");

    // 4. schema_errors > 0
    mocks.one.mockResolvedValueOnce({
      id: RUN_ID,
      provider: "openai",
      model: "gpt-4.1-mini",
      status: "completed",
      passed: false,
      max_diff: 2.0,
      schema_errors: 1,
    });
    const schemaRes = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );
    expect(schemaRes.status).toBe("error");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("activates model and inserts summary_model event when benchmark passed", async () => {
    mocks.one
      .mockResolvedValueOnce({
        id: RUN_ID,
        provider: "openai",
        model: "gpt-4.1-mini",
        status: "completed",
        passed: true,
        max_diff: 2.0,
        schema_errors: 0,
      })
      .mockResolvedValueOnce({
        id: 1,
        content_provider: "anthropic",
        content_model: "claude-opus-5-5",
        content_effort: "medium",
        summary_provider: "anthropic",
        summary_model: "claude-sonnet-4-5",
      });

    const res = await activateSummaryModelAction(
      { status: "idle" },
      makeForm({
        summaryProvider: "openai",
        summaryModel: "gpt-4.1-mini",
        benchmarkRunId: RUN_ID,
      }),
    );

    expect(res).toEqual({
      status: "saved",
      message: "Đã đổi model chấm tóm tắt.",
    });
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(String(mocks.query.mock.calls[0][0])).toContain("insert into public.ai_setting");
    expect(String(mocks.query.mock.calls[1][0])).toContain("insert into public.ai_setting_event");
    expect(mocks.query.mock.calls[1][1]).toContain(RUN_ID);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });
});

describe("saveSpeechSettingsAction", () => {
  it("chặn non-admin bằng requireAdmin", async () => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(
      saveSpeechSettingsAction(
        { status: "idle" },
        makeForm({ speechProvider: "azure", speechDailyLimitSeconds: "300" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
  });

  it("từ chối nhà cung cấp chưa cấu hình hoặc giới hạn ngoài 0..3600", async () => {
    delete process.env.AZURE_SPEECH_KEY;
    delete process.env.AZURE_SPEECH_REGION;
    process.env.NOIDI_SPEECH_FAKE = "1";

    const noAzureKey = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ speechProvider: "azure", speechDailyLimitSeconds: "300" }),
    );
    expect(noAzureKey.status).toBe("error");

    const overMax = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ speechProvider: "fake", speechDailyLimitSeconds: "4000" }),
    );
    expect(overMax.status).toBe("error");

    const negative = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ speechProvider: "fake", speechDailyLimitSeconds: "-5" }),
    );
    expect(negative.status).toBe("error");
    expect(mocks.withUser).not.toHaveBeenCalled();
  });

  it("upsert ai_setting, ghi event speech_settings và revalidate /admin layout", async () => {
    process.env.AZURE_SPEECH_KEY = "az-key";
    process.env.AZURE_SPEECH_REGION = "southeastasia";
    process.env.NOIDI_SPEECH_FAKE = "1";
    mocks.one.mockResolvedValueOnce({
      id: 1,
      content_provider: "anthropic",
      content_model: "claude-opus-5-5",
      content_effort: "medium",
      summary_provider: "openai",
      summary_model: "gpt-4.1-mini",
      speech_provider: "azure",
      speech_daily_limit_seconds: 300,
    });

    const res = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ speechProvider: "fake", speechDailyLimitSeconds: "30" }),
    );

    expect(res).toEqual({
      status: "saved",
      message: "Đã lưu cài đặt chấm phát âm.",
    });
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(String(mocks.query.mock.calls[0][0])).toContain("speech_provider");
    expect(String(mocks.query.mock.calls[1][0])).toContain("speech_settings");
    expect(mocks.query.mock.calls[1][1]).toEqual(["admin-1", "azure", "300s", "fake", "30s"]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });

  it("lưu ngưỡng màu hợp lệ cho 4 trình độ và ghi tóm tắt vào event", async () => {
    process.env.NOIDI_SPEECH_FAKE = "1";
    mocks.one.mockResolvedValueOnce({
      id: 1,
      content_provider: "anthropic",
      content_model: "claude-opus-5-5",
      content_effort: "medium",
      summary_provider: "openai",
      summary_model: "gpt-4.1-mini",
      speech_provider: "fake",
      speech_daily_limit_seconds: 300,
    });

    const res = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({
        speechProvider: "fake",
        speechDailyLimitSeconds: "300",
        threshold_default_good: "80",
        threshold_default_warn: "60",
        threshold_A2_good: "60",
        threshold_A2_warn: "40",
        threshold_B1_good: "78",
        threshold_B1_warn: "58",
        threshold_B2_good: "85",
        threshold_B2_warn: "65",
      }),
    );

    expect(res.status).toBe("saved");
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(String(mocks.query.mock.calls[0][0])).toContain("speech_color_thresholds");
    const savedJson = JSON.parse(String(mocks.query.mock.calls[0][1][7]));
    expect(savedJson.A2).toEqual({ good: 60, warn: 40 });
    expect(mocks.query.mock.calls[1][1][4]).toBe("300s · A2:60/40");
  });

  it("từ chối ngưỡng màu sai (warn >= good, > 100, < 1, không nguyên)", async () => {
    process.env.NOIDI_SPEECH_FAKE = "1";
    const base = {
      speechProvider: "fake",
      speechDailyLimitSeconds: "300",
      threshold_default_good: "80",
      threshold_default_warn: "60",
      threshold_A2_good: "70",
      threshold_A2_warn: "50",
      threshold_B1_good: "80",
      threshold_B1_warn: "60",
      threshold_B2_good: "80",
      threshold_B2_warn: "60",
    };

    const warnGeGood = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ ...base, threshold_A2_good: "50", threshold_A2_warn: "50" }),
    );
    expect(warnGeGood.status).toBe("error");

    const over100 = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ ...base, threshold_B2_good: "101" }),
    );
    expect(over100.status).toBe("error");

    const nonInt = await saveSpeechSettingsAction(
      { status: "idle" },
      makeForm({ ...base, threshold_B1_warn: "55.5" }),
    );
    expect(nonInt.status).toBe("error");
    expect(mocks.withUser).not.toHaveBeenCalled();
  });
});
