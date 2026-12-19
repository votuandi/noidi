import {
  LlmClientError,
  type CompleteJsonOptions,
  type LlmJsonRequest,
  type LlmJsonResponse,
  type LlmProviderName,
  type ResolvedLlmConfig,
} from "./types";

export * from "./types";

export const DEFAULT_SUMMARY_MODELS: Record<LlmProviderName, string> = {
  anthropic: "claude-sonnet-4-5",
  openai: "gpt-4.1-mini",
  gemini: "gemini-2.5-flash",
  fake: "fake",
};

export const DEFAULT_CONTENT_MODELS: Record<LlmProviderName, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-6.1-sol",
  gemini: "gemini-3.5-flash",
  fake: "fake",
};

export const SUGGESTED_SUMMARY_MODELS: Record<LlmProviderName, readonly string[]> = {
  anthropic: ["claude-sonnet-4-5", "claude-haiku-4-5-20251001", "claude-opus-5-5"],
  openai: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini"],
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro"],
  fake: ["fake"],
};

export const SUGGESTED_CONTENT_MODELS: Record<LlmProviderName, readonly string[]> = {
  anthropic: ["claude-opus-5-5", "claude-sonnet-4-5"],
  openai: ["gpt-6.1-sol", "gpt-4.1"],
  gemini: ["gemini-3.5-flash", "gemini-2.5-pro"],
  fake: ["fake"],
};

export type AvailableAiProvider = {
  name: LlmProviderName;
  label: string;
  defaultSummaryModel: string;
  defaultContentModel: string;
  suggestedSummaryModels: readonly string[];
  suggestedContentModels: readonly string[];
};

const PROVIDER_LABELS: Record<LlmProviderName, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI (GPT)",
  gemini: "Google (Gemini)",
  fake: "Giả lập (Fake)",
};

export function listAvailableAiProviders(
  env: Record<string, string | undefined> = process.env,
): AvailableAiProvider[] {
  const candidates: Array<{ name: LlmProviderName; available: boolean }> = [
    { name: "anthropic", available: Boolean(env.ANTHROPIC_API_KEY?.trim()) },
    { name: "openai", available: Boolean(env.OPENAI_API_KEY?.trim()) },
    { name: "gemini", available: Boolean(env.GEMINI_API_KEY?.trim()) },
    { name: "fake", available: env.NOIDI_LLM_FAKE === "1" },
  ];

  return candidates
    .filter((item) => item.available)
    .map(({ name }) => ({
      name,
      label: PROVIDER_LABELS[name],
      defaultSummaryModel: DEFAULT_SUMMARY_MODELS[name],
      defaultContentModel: DEFAULT_CONTENT_MODELS[name],
      suggestedSummaryModels: SUGGESTED_SUMMARY_MODELS[name],
      suggestedContentModels: SUGGESTED_CONTENT_MODELS[name],
    }));
}

const DEFAULT_TIMEOUT_MS = 7500;

function isProviderName(value: string): value is LlmProviderName {
  return value === "anthropic" || value === "openai" || value === "gemini" || value === "fake";
}

export function resolveSummaryLlmConfig(
  env: Record<string, string | undefined> = process.env,
): ResolvedLlmConfig {
  const rawProvider = (
    env.NOIDI_SUMMARY_PROVIDER?.trim() ||
    env.NOIDI_LLM_PROVIDER?.trim() ||
    "anthropic"
  ).toLowerCase();

  if (!isProviderName(rawProvider)) {
    return {
      error: "invalid_config",
      message: "Dịch vụ chấm tóm tắt chưa được cấu hình đúng.",
    };
  }

  const provider: LlmProviderName = rawProvider;
  const model = env.NOIDI_SUMMARY_MODEL?.trim() || DEFAULT_SUMMARY_MODELS[provider];

  if (provider === "fake") {
    if (env.NOIDI_LLM_FAKE !== "1") {
      return {
        error: "unavailable",
        message: "Chế độ giả lập chưa được bật.",
      };
    }
    return { provider, model, apiKey: "" };
  }

  const keyByProvider: Record<Exclude<LlmProviderName, "fake">, string | undefined> = {
    anthropic: env.ANTHROPIC_API_KEY,
    openai: env.OPENAI_API_KEY,
    gemini: env.GEMINI_API_KEY,
  };

  const apiKey = keyByProvider[provider]?.trim() ?? "";
  if (!apiKey) {
    return {
      error: "unavailable",
      message: "Dịch vụ chấm tóm tắt chưa sẵn sàng.",
    };
  }

  return { provider, model, apiKey };
}

function extractOpenAiJsonText(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;

  if (Array.isArray(obj.output)) {
    for (const item of obj.output) {
      if (!item || typeof item !== "object") continue;
      const content = (item as { content?: unknown }).content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        if (!part || typeof part !== "object") continue;
        const p = part as Record<string, unknown>;
        if (p.type === "refusal") return null;
        if (p.type === "output_text" && typeof p.text === "string" && p.text.trim()) {
          return p.text.trim();
        }
      }
    }
  }
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  return null;
}

function extractAnthropicText(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const content = (data as { content?: unknown }).content;
  if (!Array.isArray(content)) return null;
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block as Record<string, unknown>;
    if (b.type === "text" && typeof b.text === "string" && b.text.trim()) {
      return b.text.trim();
    }
  }
  return null;
}

function extractGeminiText(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0];
  if (!first || typeof first !== "object") return null;
  const content = (first as { content?: unknown }).content;
  if (!content || typeof content !== "object") return null;
  const parts = (content as { parts?: unknown }).parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    const text = (part as { text?: unknown }).text;
    if (typeof text === "string" && text.trim()) {
      return text.trim();
    }
  }
  return null;
}

function isAbortOrTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = (error as { name?: unknown }).name;
  return name === "TimeoutError" || name === "AbortError";
}

async function callOpenAi(
  req: LlmJsonRequest,
  model: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<string> {
  const res = await fetchImpl("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      store: false,
      temperature: 0,
      input: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      text: {
        format: {
          type: "json_schema",
          name: req.schemaName,
          strict: true,
          schema: req.schema,
        },
      },
    }),
    signal,
  });

  if (!res.ok) {
    throw new LlmClientError("upstream_error", "Không thể kết nối dịch vụ chấm tóm tắt.");
  }

  const data: unknown = await res.json();
  const text = extractOpenAiJsonText(data);
  if (!text) {
    throw new LlmClientError("upstream_error", "Phản hồi từ AI không có nội dung.");
  }
  return text;
}

async function callAnthropic(
  req: LlmJsonRequest,
  model: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<string> {
  const res = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      temperature: 0,
      system: req.system,
      messages: [{ role: "user", content: req.user }],
    }),
    signal,
  });

  if (!res.ok) {
    throw new LlmClientError("upstream_error", "Không thể kết nối dịch vụ chấm tóm tắt.");
  }

  const data: unknown = await res.json();
  const text = extractAnthropicText(data);
  if (!text) {
    throw new LlmClientError("upstream_error", "Phản hồi từ AI không có nội dung.");
  }
  return text;
}

async function callGemini(
  req: LlmJsonRequest,
  model: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: "user", parts: [{ text: req.user }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
    signal,
  });

  if (!res.ok) {
    throw new LlmClientError("upstream_error", "Không thể kết nối dịch vụ chấm tóm tắt.");
  }

  const data: unknown = await res.json();
  const text = extractGeminiText(data);
  if (!text) {
    throw new LlmClientError("upstream_error", "Phản hồi từ AI không có nội dung.");
  }
  return text;
}

export async function completeJson(
  req: LlmJsonRequest,
  opts: CompleteJsonOptions = {},
): Promise<LlmJsonResponse> {
  const baseEnv = opts.env ?? process.env;
  const effectiveEnv: Record<string, string | undefined> = {
    ...baseEnv,
    ...(opts.provider ? { NOIDI_SUMMARY_PROVIDER: opts.provider } : {}),
    ...(opts.model ? { NOIDI_SUMMARY_MODEL: opts.model } : {}),
  };

  const resolved = resolveSummaryLlmConfig(effectiveEnv);
  if ("error" in resolved) {
    throw new LlmClientError(resolved.error, resolved.message);
  }

  const startedAt = Date.now();
  const { provider, model, apiKey } = resolved;
  const modelId = `${provider}:${model}`;

  if (provider === "fake") {
    const rawText = opts.fakeResponder ? opts.fakeResponder(req) : "{}";
    return {
      rawText,
      provider,
      model,
      modelId,
      latencyMs: Date.now() - startedAt,
    };
  }

  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);

  try {
    let rawText: string;
    if (provider === "openai") {
      rawText = await callOpenAi(req, model, apiKey, fetchImpl, signal);
    } else if (provider === "anthropic") {
      rawText = await callAnthropic(req, model, apiKey, fetchImpl, signal);
    } else {
      rawText = await callGemini(req, model, apiKey, fetchImpl, signal);
    }
    return {
      rawText,
      provider,
      model,
      modelId,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (error instanceof LlmClientError) throw error;
    if (isAbortOrTimeout(error)) {
      throw new LlmClientError("timeout", "Hết thời gian chờ phản hồi từ AI.");
    }
    throw new LlmClientError("upstream_error", "Lỗi kết nối tới dịch vụ AI.");
  }
}
