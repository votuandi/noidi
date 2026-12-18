import { describe, expect, it, vi } from "vitest";
import {
  completeJson,
  DEFAULT_CONTENT_MODELS,
  DEFAULT_SUMMARY_MODELS,
  listAvailableAiProviders,
  LlmClientError,
  resolveSummaryLlmConfig,
  type LlmJsonRequest,
} from "./providers";

const SAMPLE_REQ: LlmJsonRequest = {
  system: "You are a strict grader.",
  user: "Grade this summary.",
  schemaName: "summary_grade",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["ok"],
    properties: { ok: { type: "boolean" } },
  },
};

describe("resolveSummaryLlmConfig", () => {
  it("defaults to anthropic and respects NOIDI_SUMMARY_PROVIDER over NOIDI_LLM_PROVIDER", () => {
    const res1 = resolveSummaryLlmConfig({ ANTHROPIC_API_KEY: "sk-ant-123" });
    expect(res1).toEqual({
      provider: "anthropic",
      model: DEFAULT_SUMMARY_MODELS.anthropic,
      apiKey: "sk-ant-123",
    });

    const res2 = resolveSummaryLlmConfig({
      NOIDI_LLM_PROVIDER: "openai",
      OPENAI_API_KEY: "sk-open-123",
    });
    expect(res2).toEqual({
      provider: "openai",
      model: DEFAULT_SUMMARY_MODELS.openai,
      apiKey: "sk-open-123",
    });

    const res3 = resolveSummaryLlmConfig({
      NOIDI_LLM_PROVIDER: "openai",
      NOIDI_SUMMARY_PROVIDER: "GEMINI",
      NOIDI_SUMMARY_MODEL: "gemini-2.5-pro",
      GEMINI_API_KEY: "gm-key-123",
    });
    expect(res3).toEqual({
      provider: "gemini",
      model: "gemini-2.5-pro",
      apiKey: "gm-key-123",
    });
  });

  it("blocks fake provider unless NOIDI_LLM_FAKE === '1'", () => {
    const denied = resolveSummaryLlmConfig({ NOIDI_SUMMARY_PROVIDER: "fake" });
    expect(denied).toMatchObject({ error: "unavailable" });

    const deniedWrongVal = resolveSummaryLlmConfig({
      NOIDI_SUMMARY_PROVIDER: "fake",
      NOIDI_LLM_FAKE: "true",
    });
    expect(deniedWrongVal).toMatchObject({ error: "unavailable" });

    const allowed = resolveSummaryLlmConfig({
      NOIDI_SUMMARY_PROVIDER: "fake",
      NOIDI_LLM_FAKE: "1",
    });
    expect(allowed).toEqual({ provider: "fake", model: "fake", apiKey: "" });
  });

  it("returns unavailable without leaking env var names when API key is missing", () => {
    const res = resolveSummaryLlmConfig({ NOIDI_SUMMARY_PROVIDER: "openai" });
    expect("error" in res).toBe(true);
    if ("error" in res) {
      expect(res.error).toBe("unavailable");
      expect(res.message).not.toMatch(/OPENAI|API_KEY|ANTHROPIC|GEMINI/i);
    }
  });

  it("returns invalid_config for unknown provider", () => {
    const res = resolveSummaryLlmConfig({ NOIDI_SUMMARY_PROVIDER: "unknown-llm" });
    expect(res).toMatchObject({ error: "invalid_config" });
  });
});

describe("completeJson", () => {
  it("calls OpenAI Responses API with store:false, temperature:0, json_schema and clean headers", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toBe("https://api.openai.com/v1/responses");
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer sk-test-openai");
      expect(headers.Cookie).toBeUndefined();
      expect(Object.keys(headers).sort()).toEqual(["Authorization", "Content-Type"]);

      const body = JSON.parse(String(init?.body));
      expect(body.store).toBe(false);
      expect(body.temperature).toBe(0);
      expect(body.model).toBe("gpt-4.1-mini");
      expect(body.text.format.type).toBe("json_schema");
      expect(body.text.format.strict).toBe(true);
      expect(JSON.stringify(body)).not.toMatch(/userId|email|cookie/i);

      return new Response(
        JSON.stringify({
          output: [{ content: [{ type: "output_text", text: '{"ok":true}' }] }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const out = await completeJson(SAMPLE_REQ, {
      env: { NOIDI_SUMMARY_PROVIDER: "openai", OPENAI_API_KEY: "sk-test-openai" },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(out.provider).toBe("openai");
    expect(out.model).toBe("gpt-4.1-mini");
    expect(out.modelId).toBe("openai:gpt-4.1-mini");
    expect(out.rawText).toBe('{"ok":true}');
  });

  it("calls Anthropic Messages API with temperature:0 and clean headers", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://api.anthropic.com/v1/messages");
      const headers = init?.headers as Record<string, string>;
      expect(headers["x-api-key"]).toBe("sk-ant-test");
      expect(headers["anthropic-version"]).toBe("2023-06-01");
      expect(headers.Cookie).toBeUndefined();

      const body = JSON.parse(String(init?.body));
      expect(body.temperature).toBe(0);
      expect(body.max_tokens).toBe(1200);
      expect(body.system).toBe(SAMPLE_REQ.system);
      expect(body.messages).toEqual([{ role: "user", content: SAMPLE_REQ.user }]);

      return new Response(
        JSON.stringify({
          content: [{ type: "text", text: '{"ok":true}' }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const out = await completeJson(SAMPLE_REQ, {
      env: { NOIDI_SUMMARY_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-ant-test" },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(out.modelId).toBe("anthropic:claude-sonnet-4-5");
    expect(out.rawText).toBe('{"ok":true}');
  });

  it("calls Gemini API with x-goog-api-key header (not in URL query) and temperature:0", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      );
      expect(url).not.toContain("key=");
      const headers = init?.headers as Record<string, string>;
      expect(headers["x-goog-api-key"]).toBe("gm-secret");
      expect(headers.Cookie).toBeUndefined();

      const body = JSON.parse(String(init?.body));
      expect(body.generationConfig.temperature).toBe(0);
      expect(body.generationConfig.responseMimeType).toBe("application/json");

      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const out = await completeJson(SAMPLE_REQ, {
      env: { NOIDI_SUMMARY_PROVIDER: "gemini", GEMINI_API_KEY: "gm-secret" },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(out.modelId).toBe("gemini:gemini-2.5-flash");
    expect(out.rawText).toBe('{"ok":true}');
  });

  it("uses fakeResponder when fake mode is explicitly enabled", async () => {
    const out = await completeJson(SAMPLE_REQ, {
      env: { NOIDI_SUMMARY_PROVIDER: "fake", NOIDI_LLM_FAKE: "1" },
      fakeResponder: () => '{"ok":true}',
    });
    expect(out.provider).toBe("fake");
    expect(out.modelId).toBe("fake:fake");
    expect(out.rawText).toBe('{"ok":true}');
  });

  it("maps upstream HTTP error and timeout to LlmClientError", async () => {
    const errFetch = vi.fn(async () => new Response("bad gateway", { status: 502 }));
    await expect(
      completeJson(SAMPLE_REQ, {
        env: { NOIDI_SUMMARY_PROVIDER: "openai", OPENAI_API_KEY: "sk-1" },
        fetchImpl: errFetch as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ name: "LlmClientError", code: "upstream_error" });

    const timeoutFetch = vi.fn(async () => {
      const err = new Error("timed out");
      err.name = "TimeoutError";
      throw err;
    });
    await expect(
      completeJson(SAMPLE_REQ, {
        env: { NOIDI_SUMMARY_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-1" },
        fetchImpl: timeoutFetch as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(LlmClientError);
    await expect(
      completeJson(SAMPLE_REQ, {
        env: { NOIDI_SUMMARY_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-1" },
        fetchImpl: timeoutFetch as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "timeout" });
  });
});

describe("listAvailableAiProviders", () => {
  it("returns empty array when no API keys or fake mode are set", () => {
    expect(listAvailableAiProviders({})).toEqual([]);
    expect(listAvailableAiProviders({ ANTHROPIC_API_KEY: "   ", NOIDI_LLM_FAKE: "0" })).toEqual([]);
  });

  it("returns only configured providers and never leaks API key strings", () => {
    const env = {
      ANTHROPIC_API_KEY: "sk-ant-super-secret-xyz",
      GEMINI_API_KEY: "gm-super-secret-abc",
    };
    const list = listAvailableAiProviders(env);
    expect(list.map((p) => p.name)).toEqual(["anthropic", "gemini"]);
    expect(list[0].defaultContentModel).toBe(DEFAULT_CONTENT_MODELS.anthropic);
    expect(list[0].defaultSummaryModel).toBe(DEFAULT_SUMMARY_MODELS.anthropic);
    const serialized = JSON.stringify(list);
    expect(serialized).not.toContain("sk-ant-super-secret-xyz");
    expect(serialized).not.toContain("gm-super-secret-abc");
  });

  it("includes fake only when NOIDI_LLM_FAKE === '1'", () => {
    expect(listAvailableAiProviders({ NOIDI_LLM_FAKE: "true" })).toEqual([]);
    const list = listAvailableAiProviders({ NOIDI_LLM_FAKE: "1" });
    expect(list.map((p) => p.name)).toEqual(["fake"]);
  });
});
