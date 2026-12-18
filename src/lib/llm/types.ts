export type LlmProviderName = "anthropic" | "openai" | "gemini" | "fake";

export type LlmJsonRequest = {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
};

export type LlmJsonResponse = {
  rawText: string;
  provider: LlmProviderName;
  model: string;
  modelId: string;
  latencyMs: number;
};

export type LlmErrorCode = "unavailable" | "timeout" | "upstream_error" | "invalid_config";

export class LlmClientError extends Error {
  readonly code: LlmErrorCode;

  constructor(code: LlmErrorCode, message: string) {
    super(message);
    this.name = "LlmClientError";
    this.code = code;
  }
}

export type ResolvedLlmConfig =
  | {
      provider: LlmProviderName;
      model: string;
      apiKey: string;
    }
  | {
      error: LlmErrorCode;
      message: string;
    };

export type CompleteJsonOptions = {
  provider?: LlmProviderName;
  model?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  fakeResponder?: (req: LlmJsonRequest) => string;
};
