import { normalizePhonemeToIpa } from "./phonemes";
import {
  ScoringError,
  type AssessOptions,
  type AssessmentResult,
  type PhonemeScore,
  type PronunciationAdapter,
  type WordErrorType,
  type WordScore,
} from "./types";
import { getModeAudioLimits, parseWavInfo, rebuildCleanWav16kMono } from "./wav";

export const DEFAULT_ASSESS_TIMEOUT_MS = 8_000;
const STS_TOKEN_TTL_MS = 9 * 60_000; // 9 phút (Azure STS sống 10 phút)
const TICKS_PER_MS = 10_000;

interface CachedStsToken {
  token: string;
  expiresAt: number;
}

const stsTokenCache = new Map<string, CachedStsToken>();

export function clearAzureStsTokenCache(): void {
  stsTokenCache.clear();
}

function redactSecret(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join("[REDACTED]");
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function mapErrorType(raw: unknown): WordErrorType {
  if (typeof raw !== "string") return "none";
  switch (raw.toLowerCase()) {
    case "mispronunciation":
      return "mispronunciation";
    case "omission":
      return "omission";
    case "insertion":
      return "insertion";
    default:
      return "none";
  }
}

interface AzurePhonemeRaw {
  Phoneme?: unknown;
  AccuracyScore?: unknown;
  PronunciationAssessment?: {
    AccuracyScore?: unknown;
  };
}

interface AzureWordRaw {
  Word?: unknown;
  Offset?: unknown;
  Duration?: unknown;
  AccuracyScore?: unknown;
  ErrorType?: unknown;
  PronunciationAssessment?: {
    AccuracyScore?: unknown;
    ErrorType?: unknown;
  };
  Phonemes?: AzurePhonemeRaw[];
}

interface AzureNBestRaw {
  PronScore?: unknown;
  AccuracyScore?: unknown;
  FluencyScore?: unknown;
  CompletenessScore?: unknown;
  ProsodyScore?: unknown;
  PronunciationAssessment?: {
    PronScore?: unknown;
    AccuracyScore?: unknown;
    FluencyScore?: unknown;
    CompletenessScore?: unknown;
    ProsodyScore?: unknown;
  };
  Words?: AzureWordRaw[];
}

interface AzureResponseRaw {
  RecognitionStatus?: unknown;
  NBest?: AzureNBestRaw[];
}

export function parseAzureAssessmentJson(
  raw: unknown,
  referenceText: string,
  locale: string,
  meta: { latencyMs: number; audioSeconds: number },
): AssessmentResult {
  if (!raw || typeof raw !== "object") {
    throw new ScoringError("provider_error", "Phản hồi từ dịch vụ chấm phát âm không hợp lệ.", {
      status: 502,
    });
  }

  const data = raw as AzureResponseRaw;
  const best = Array.isArray(data.NBest) ? data.NBest[0] : undefined;
  if (!best || typeof best !== "object") {
    throw new ScoringError(
      "provider_error",
      "Không nhận diện được giọng nói trong bản ghi. Hãy thử nói rõ hơn và chấm lại.",
      { status: 502 },
    );
  }

  const pa = best.PronunciationAssessment;
  const overall = toFiniteNumber(pa?.PronScore ?? best.PronScore) ?? 0;
  const accuracy = toFiniteNumber(pa?.AccuracyScore ?? best.AccuracyScore) ?? 0;
  const fluency = toFiniteNumber(pa?.FluencyScore ?? best.FluencyScore) ?? 0;
  const completeness = toFiniteNumber(pa?.CompletenessScore ?? best.CompletenessScore) ?? 0;
  const prosody = toFiniteNumber(pa?.ProsodyScore ?? best.ProsodyScore);

  const rawWords = Array.isArray(best.Words) ? best.Words : [];
  const words: WordScore[] = rawWords.map((item, index) => {
    const wordPa = item.PronunciationAssessment;
    const offsetTicks = toFiniteNumber(item.Offset);
    const durationTicks = toFiniteNumber(item.Duration);
    const startMs = offsetTicks !== null ? Math.round(offsetTicks / TICKS_PER_MS) : null;
    const endMs =
      offsetTicks !== null && durationTicks !== null
        ? Math.round((offsetTicks + durationTicks) / TICKS_PER_MS)
        : null;

    const rawPhonemes = Array.isArray(item.Phonemes) ? item.Phonemes : [];
    const phonemes: PhonemeScore[] = rawPhonemes
      .map((p) => {
        const symbol = typeof p.Phoneme === "string" ? normalizePhonemeToIpa(p.Phoneme) : "";
        return {
          phoneme: symbol,
          score: toFiniteNumber(p.PronunciationAssessment?.AccuracyScore ?? p.AccuracyScore),
        };
      })
      .filter((p) => p.phoneme.length > 0);

    return {
      index,
      word: typeof item.Word === "string" ? item.Word : "",
      score: toFiniteNumber(wordPa?.AccuracyScore ?? item.AccuracyScore),
      errorType: mapErrorType(wordPa?.ErrorType ?? item.ErrorType),
      startMs,
      endMs,
      phonemes,
    };
  });

  return {
    provider: "azure",
    referenceText,
    locale,
    overall: Math.round(overall * 10) / 10,
    accuracy: Math.round(accuracy * 10) / 10,
    fluency: Math.round(fluency * 10) / 10,
    completeness: Math.round(completeness * 10) / 10,
    prosody: prosody !== null ? Math.round(prosody * 10) / 10 : null,
    words,
    latencyMs: Math.max(0, Math.round(meta.latencyMs)),
    audioSeconds: meta.audioSeconds,
  };
}

async function toUint8Array(audio: ArrayBuffer | Uint8Array | Blob): Promise<Uint8Array> {
  if (audio instanceof Uint8Array) return audio;
  if (audio instanceof ArrayBuffer) return new Uint8Array(audio);
  return new Uint8Array(await audio.arrayBuffer());
}

function createCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Timeout", "TimeoutError"));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

export interface AzureAdapterConfig {
  apiKey: string;
  region: string;
  fetchFn?: typeof fetch;
  nowFn?: () => number;
}

export class AzurePronunciationAdapter implements PronunciationAdapter {
  readonly provider = "azure" as const;
  private readonly apiKey: string;
  private readonly region: string;
  private readonly fetchFn: typeof fetch;
  private readonly nowFn: () => number;

  constructor(config: AzureAdapterConfig) {
    this.apiKey = config.apiKey.trim();
    this.region = config.region.trim();
    this.fetchFn = config.fetchFn ?? fetch;
    this.nowFn = config.nowFn ?? (() => Date.now());

    if (!this.apiKey || !this.region) {
      throw new ScoringError("unavailable", "Chưa cấu hình khóa hoặc vùng Azure Speech.", {
        status: 503,
      });
    }
  }

  private getCacheKey(): string {
    return `${this.region}\0${this.apiKey}`;
  }

  private async getStsToken(signal: AbortSignal): Promise<string> {
    const cacheKey = this.getCacheKey();
    const now = this.nowFn();
    const cached = stsTokenCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.token;
    }

    const url = `https://${this.region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`;
    const res = await this.fetchFn(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": this.apiKey,
      },
      signal,
    });

    if (!res.ok) {
      const body = redactSecret(await res.text().catch(() => ""), this.apiKey).slice(0, 200);
      throw new ScoringError(
        "provider_error",
        `Không thể lấy mã phiên Azure Speech (${res.status})${body ? `: ${body}` : "."}`,
        { status: 502 },
      );
    }

    const token = (await res.text()).trim();
    if (!token) {
      throw new ScoringError("provider_error", "Azure Speech trả về mã phiên trống.", {
        status: 502,
      });
    }

    stsTokenCache.set(cacheKey, {
      token,
      expiresAt: now + STS_TOKEN_TTL_MS,
    });
    return token;
  }

  async assess(
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale = "en-US",
    options?: AssessOptions,
  ): Promise<AssessmentResult> {
    const bytes = await toUint8Array(audio);
    const modeLimits = getModeAudioLimits(options?.mode);
    const wavInfo = parseWavInfo(bytes, modeLimits);
    const timeoutMs = options?.timeoutMs ?? DEFAULT_ASSESS_TIMEOUT_MS;
    const { signal, didTimeout, cleanup } = createCombinedSignal(timeoutMs, options?.signal);
    const startedAt = this.nowFn();

    let stsToken = "";

    try {
      stsToken = await this.getStsToken(signal);

      const paConfig = {
        ReferenceText: referenceText,
        GradingSystem: "HundredMark",
        Granularity: "Phoneme",
        Dimension: "Comprehensive",
        EnableMiscue: true,
        PhonemeAlphabet: "IPA",
        EnableProsodyAssessment: true,
      };
      const paHeader = Buffer.from(JSON.stringify(paConfig), "utf8").toString("base64");

      const url = `https://${this.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed`;
      const bodyBytes = rebuildCleanWav16kMono(bytes, wavInfo);

      const res = await this.fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stsToken}`,
          "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
          "Pronunciation-Assessment": paHeader,
        },
        body: bodyBytes.buffer as ArrayBuffer,
        signal,
      });

      if (!res.ok) {
        if (res.status === 401) {
          stsTokenCache.delete(this.getCacheKey());
        }
        const rawErr = redactSecret(
          redactSecret(await res.text().catch(() => ""), this.apiKey),
          stsToken,
        ).slice(0, 200);
        throw new ScoringError(
          "provider_error",
          `Dịch vụ chấm phát âm trả lỗi ${res.status}${rawErr ? `: ${rawErr}` : "."}`,
          { status: 502 },
        );
      }

      const json: unknown = await res.json();
      const latencyMs = Math.max(0, this.nowFn() - startedAt);
      return parseAzureAssessmentJson(json, referenceText, locale, {
        latencyMs,
        audioSeconds: wavInfo.audioSeconds,
      });
    } catch (err) {
      const cleanMessage = (msg: string) =>
        redactSecret(redactSecret(msg, this.apiKey), stsToken);

      if (err instanceof ScoringError) {
        throw new ScoringError(err.code, cleanMessage(err.message), {
          status: err.status,
          quota: err.quota,
        });
      }

      if (didTimeout() || (err instanceof Error && err.name === "TimeoutError")) {
        const timeoutSec = Math.max(1, Math.round(timeoutMs / 1000));
        throw new ScoringError(
          "timeout",
          `Quá thời gian chấm phát âm (${timeoutSec} giây). Bản ghi vẫn được giữ — hãy bấm Chấm lại.`,
          { status: 504 },
        );
      }

      const rawMsg = err instanceof Error ? err.message : String(err);
      throw new ScoringError(
        "network",
        `Lỗi kết nối dịch vụ chấm phát âm: ${cleanMessage(rawMsg)}`,
        { status: 502 },
      );
    } finally {
      cleanup();
    }
  }
}
