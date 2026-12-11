import { lookupFakeEnabled, lookupNetworkEnabled } from "./lookup";

export type ProviderLookupResult =
  | {
      kind: "ok";
      ipa: string;
      meaningVi: string;
      meaningSource: "auto_dict" | "auto_ai";
      providerModel: string;
    }
  | { kind: "unavailable" }
  | { kind: "failed" };

export type FetchExternalLookupInput = {
  term: string;
  contextText: string;
  payloadIpa: string | null;
  isPhrase: boolean;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  totalTimeoutMs?: number;
  dictTimeoutMs?: number;
};

const DEFAULT_MODEL = "gpt-4.1-mini";
const DEFAULT_TOTAL_TIMEOUT_MS = 1800;
const DEFAULT_DICT_TIMEOUT_MS = 700;

type DictResult = {
  phonetic: string | null;
  definitions: string[];
};

function normalizeIpa(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.slice(0, 120);
}

async function fetchFreeDictionary(
  term: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<DictResult> {
  try {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term)}`;
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
    if (!res.ok) return { phonetic: null, definitions: [] };
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return { phonetic: null, definitions: [] };

    let phonetic: string | null = null;
    const definitions: string[] = [];

    for (const entry of data) {
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;
      if (!phonetic && typeof obj.phonetic === "string" && obj.phonetic.trim()) {
        phonetic = obj.phonetic.trim();
      }
      if (!phonetic && Array.isArray(obj.phonetics)) {
        for (const p of obj.phonetics) {
          if (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string") {
            const text = ((p as { text: string }).text).trim();
            if (text) {
              phonetic = text;
              break;
            }
          }
        }
      }
      if (Array.isArray(obj.meanings) && definitions.length < 3) {
        for (const m of obj.meanings) {
          if (!m || typeof m !== "object" || !Array.isArray((m as { definitions?: unknown }).definitions)) continue;
          for (const d of (m as { definitions: unknown[] }).definitions) {
            if (definitions.length >= 3) break;
            if (d && typeof d === "object" && typeof (d as { definition?: unknown }).definition === "string") {
              const def = ((d as { definition: string }).definition).trim();
              if (def) definitions.push(def);
            }
          }
        }
      }
    }
    return { phonetic, definitions };
  } catch {
    return { phonetic: null, definitions: [] };
  }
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

export async function fetchExternalLookup(
  input: FetchExternalLookupInput,
): Promise<ProviderLookupResult> {
  const env = input.env ?? process.env;
  if (lookupFakeEnabled(env)) {
    return {
      kind: "ok",
      ipa: normalizeIpa(input.payloadIpa) || "/tɛst/",
      meaningVi: "Nghĩa tự động (mẫu)",
      meaningSource: input.isPhrase ? "auto_ai" : "auto_dict",
      providerModel: "fake",
    };
  }

  if (!lookupNetworkEnabled(env)) {
    return { kind: "unavailable" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const apiKey = env.OPENAI_API_KEY!.trim();
  const model = env.NOIDI_LOOKUP_MODEL?.trim() || DEFAULT_MODEL;
  const totalTimeoutMs = input.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  const dictTimeoutMs = Math.min(input.dictTimeoutMs ?? DEFAULT_DICT_TIMEOUT_MS, totalTimeoutMs);

  const deadline = Date.now() + totalTimeoutMs;
  const totalSignal = AbortSignal.timeout(totalTimeoutMs);

  let dict: DictResult = { phonetic: null, definitions: [] };
  if (!input.isPhrase) {
    const dictSignal = AbortSignal.any([totalSignal, AbortSignal.timeout(dictTimeoutMs)]);
    dict = await fetchFreeDictionary(input.term, fetchImpl, dictSignal);
  }

  const remainingMs = deadline - Date.now();
  if (remainingMs <= 50 || totalSignal.aborted) {
    return { kind: "failed" };
  }

  const dictHint = dict.definitions.length
    ? `\nEnglish dictionary definitions:\n- ${dict.definitions.join("\n- ")}`
    : "";

  const body = {
    model,
    store: false,
    input: [
      {
        role: "system",
        content:
          "You translate an English word or phrase into concise, natural Vietnamese for Vietnamese workplace English learners based on the sentence context. Return JSON matching the schema with meaning_vi (short Vietnamese meaning, max 120 chars) and ipa (US IPA like /.../, or empty string if unsure).",
      },
      {
        role: "user",
        content: `Term: ${input.term}\nSentence: ${input.contextText}${dictHint}`,
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "vocab_lookup",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["meaning_vi", "ipa"],
          properties: {
            meaning_vi: { type: "string" },
            ipa: { type: "string" },
          },
        },
      },
    },
  };

  try {
    const res = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: totalSignal,
    });
    if (!res.ok) return { kind: "failed" };

    const raw: unknown = await res.json();
    const jsonText = extractOpenAiJsonText(raw);
    if (!jsonText) return { kind: "failed" };

    const parsed: unknown = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object") return { kind: "failed" };
    const { meaning_vi: rawMeaning, ipa: rawIpa } = parsed as Record<string, unknown>;
    if (typeof rawMeaning !== "string" || typeof rawIpa !== "string") return { kind: "failed" };

    const meaningVi = rawMeaning.trim().slice(0, 300);
    if (!meaningVi) return { kind: "failed" };

    const ipa = normalizeIpa(input.payloadIpa) || normalizeIpa(dict.phonetic) || normalizeIpa(rawIpa);
    const meaningSource: "auto_dict" | "auto_ai" =
      !input.isPhrase && dict.definitions.length > 0 ? "auto_dict" : "auto_ai";

    return {
      kind: "ok",
      ipa,
      meaningVi,
      meaningSource,
      providerModel: model.slice(0, 80),
    };
  } catch {
    return { kind: "failed" };
  }
}

export type InFlightRunResult<T> =
  | { status: "ok"; value: T }
  | { status: "rate_limited" };

export function createInFlightCoordinator(maxPerUser = 2) {
  const inFlightByKey = new Map<string, Promise<unknown>>();
  const activeByUser = new Map<string, number>();

  return {
    async run<T>(
      userId: string,
      cacheKey: string,
      task: () => Promise<T>,
    ): Promise<InFlightRunResult<T>> {
      const existing = inFlightByKey.get(cacheKey);
      if (existing) {
        return { status: "ok", value: (await existing) as T };
      }

      const active = activeByUser.get(userId) ?? 0;
      if (active >= maxPerUser) {
        return { status: "rate_limited" };
      }

      activeByUser.set(userId, active + 1);
      const promise = (async () => {
        try {
          return await task();
        } finally {
          inFlightByKey.delete(cacheKey);
          const next = (activeByUser.get(userId) ?? 1) - 1;
          if (next <= 0) activeByUser.delete(userId);
          else activeByUser.set(userId, next);
        }
      })();
      inFlightByKey.set(cacheKey, promise);

      return { status: "ok", value: await promise };
    },
  };
}
