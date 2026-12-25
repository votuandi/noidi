import {
  ScoringError,
  type AssessOptions,
  type AssessPersistContext,
  type AssessmentResult,
  type PronunciationAdapter,
  type SpeechProviderName,
  type SpeechQuota,
} from "./types";
import { getModeAudioLimits } from "./wav";

const DEFAULT_CLIENT_TIMEOUT_MS = 8_000;
const TOKEN_REFRESH_MARGIN_MS = 30_000;

interface TokenResponse {
  token: string;
  expiresAt: string;
  ttlSeconds: number;
  provider: SpeechProviderName;
  usedSeconds: number;
  dailyLimitSeconds: number;
  remainingSeconds: number;
}

interface ErrorResponseBody {
  code?: string;
  message?: string;
  usedSeconds?: number;
  dailyLimitSeconds?: number;
  remainingSeconds?: number;
  quota?: SpeechQuota;
}

export interface ClientScoringAdapter extends PronunciationAdapter {
  fetchQuota(): Promise<SpeechQuota>;
  clearToken(): void;
  getLastQuota(): SpeechQuota | null;
}

function createAbortSignal(timeoutMs: number, externalSignal?: AbortSignal): {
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

  const onExternalAbort = () => controller.abort(externalSignal?.reason);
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

function extractQuota(body: ErrorResponseBody | null): SpeechQuota | undefined {
  if (!body) return undefined;
  if (body.quota) return body.quota;
  if (
    typeof body.usedSeconds === "number" &&
    typeof body.dailyLimitSeconds === "number"
  ) {
    const remaining =
      typeof body.remainingSeconds === "number"
        ? body.remainingSeconds
        : Math.max(0, body.dailyLimitSeconds - body.usedSeconds);
    return {
      usedSeconds: body.usedSeconds,
      dailyLimitSeconds: body.dailyLimitSeconds,
      remainingSeconds: remaining,
      exceeded: body.dailyLimitSeconds <= 0 || body.usedSeconds >= body.dailyLimitSeconds,
    };
  }
  return undefined;
}

function toAudioBlob(audio: ArrayBuffer | Uint8Array | Blob): Blob {
  if (audio instanceof Blob) return audio;
  if (audio instanceof Uint8Array) {
    return new Blob([Uint8Array.from(audio)], { type: "audio/wav" });
  }
  return new Blob([audio], { type: "audio/wav" });
}

export function createClientScoringAdapter(opts?: {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  nowFn?: () => number;
}): ClientScoringAdapter {
  const fetchFn = opts?.fetchFn ?? fetch;
  const defaultTimeoutMs = opts?.timeoutMs ?? DEFAULT_CLIENT_TIMEOUT_MS;
  const nowFn = opts?.nowFn ?? (() => Date.now());

  let cachedToken: { token: string; expiresAtMs: number; provider: SpeechProviderName } | null =
    null;
  let lastQuota: SpeechQuota | null = null;
  let currentProvider: SpeechProviderName = "azure";

  async function requestToken(signal?: AbortSignal): Promise<{
    token: string;
    quota: SpeechQuota;
  }> {
    let res: Response;
    try {
      res = await fetchFn("/api/speech-token", {
        method: "POST",
        credentials: "same-origin",
        signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new ScoringError("timeout", "Quá thời gian xin mã phiên chấm phát âm.", {
          status: 504,
        });
      }
      throw new ScoringError("network", "Không thể kết nối máy chủ để xin mã phiên chấm phát âm.");
    }

    if (res.ok) {
      const data = (await res.json()) as TokenResponse;
      const expiresAtMs = Date.parse(data.expiresAt);
      currentProvider = data.provider;
      cachedToken = {
        token: data.token,
        expiresAtMs: Number.isFinite(expiresAtMs)
          ? expiresAtMs
          : nowFn() + data.ttlSeconds * 1000,
        provider: data.provider,
      };
      const quota: SpeechQuota = {
        usedSeconds: data.usedSeconds,
        dailyLimitSeconds: data.dailyLimitSeconds,
        remainingSeconds: data.remainingSeconds,
        exceeded: data.dailyLimitSeconds <= 0 || data.usedSeconds >= data.dailyLimitSeconds,
      };
      lastQuota = quota;
      return { token: data.token, quota };
    }

    const body = (await res.json().catch(() => null)) as ErrorResponseBody | null;
    const quota = extractQuota(body);
    if (quota) lastQuota = quota;

    if (res.status === 429) {
      throw new ScoringError(
        "quota_exceeded",
        body?.message ||
          "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn vẫn có thể nghe và ghi âm bình thường.",
        { status: 429, quota },
      );
    }
    if (res.status === 401 || res.status === 403) {
      cachedToken = null;
      throw new ScoringError("unauthorized", body?.message || "Phiên đăng nhập đã hết hạn.", {
        status: res.status,
      });
    }
    if (res.status === 503) {
      throw new ScoringError(
        "unavailable",
        body?.message || "Dịch vụ chấm phát âm hiện chưa sẵn sàng.",
        { status: 503 },
      );
    }

    throw new ScoringError(
      "provider_error",
      body?.message || `Không thể xin mã phiên chấm phát âm (${res.status}).`,
      { status: res.status },
    );
  }

  async function ensureToken(signal?: AbortSignal): Promise<string> {
    if (cachedToken && cachedToken.expiresAtMs - TOKEN_REFRESH_MARGIN_MS > nowFn()) {
      return cachedToken.token;
    }
    const { token } = await requestToken(signal);
    return token;
  }

  async function sendAssess(
    token: string,
    audio: ArrayBuffer | Uint8Array | Blob,
    referenceText: string,
    locale: string,
    signal: AbortSignal,
    options?: Pick<AssessOptions, "mode" | "persist" | "purpose" | "level">,
  ): Promise<Response> {
    const form = new FormData();
    form.set("audio", toAudioBlob(audio), "recording.wav");
    form.set("referenceText", referenceText);
    form.set("locale", locale);
    if (options?.purpose) {
      form.set("purpose", options.purpose);
    }
    if (options?.level) {
      form.set("level", options.level);
    }
    const persist: AssessPersistContext | undefined = options?.persist;
    const effectiveMode = persist?.mode ?? options?.mode;
    if (effectiveMode) {
      form.set("mode", effectiveMode);
    }
    if (persist) {
      form.set("persist", "1");
      form.set("lessonSlug", persist.lessonSlug);
      form.set("segmentId", persist.segmentId);
      form.set("mode", persist.mode);
      if (typeof persist.chunkIndex === "number") {
        form.set("chunkIndex", String(persist.chunkIndex));
      }
      if (typeof persist.chunkTotal === "number") {
        form.set("chunkTotal", String(persist.chunkTotal));
      }
      if (typeof persist.passageIndex === "number") {
        form.set("passageIndex", String(persist.passageIndex));
      }
      if (Array.isArray(persist.passageSegmentIds) && persist.passageSegmentIds.length > 0) {
        form.set("passageSegmentIds", JSON.stringify(persist.passageSegmentIds));
      }
      if (typeof persist.speed === "number") {
        form.set("speed", String(persist.speed));
      }
      if (typeof persist.peekCount === "number") {
        form.set("peekCount", String(persist.peekCount));
      }
    }

    return fetchFn("/api/speech-assess", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
      signal,
    });
  }

  return {
    get provider() {
      return currentProvider;
    },

    clearToken() {
      cachedToken = null;
    },

    getLastQuota() {
      return lastQuota;
    },

    async fetchQuota(): Promise<SpeechQuota> {
      try {
        const { quota } = await requestToken();
        return quota;
      } catch (err) {
        if (err instanceof ScoringError && err.code === "quota_exceeded" && err.quota) {
          return err.quota;
        }
        throw err;
      }
    },

    async assess(
      audio: ArrayBuffer | Uint8Array | Blob,
      referenceText: string,
      locale = "en-US",
      options?: AssessOptions,
    ): Promise<AssessmentResult> {
      const effectiveMode = options?.persist?.mode ?? options?.mode;
      const modeLimits = getModeAudioLimits(effectiveMode);
      const timeoutMs =
        options?.timeoutMs ??
        (effectiveMode && effectiveMode !== "repeat" ? modeLimits.timeoutMs : defaultTimeoutMs);
      const timeoutSeconds = Math.max(1, Math.round(timeoutMs / 1000));
      const { signal, didTimeout, cleanup } = createAbortSignal(timeoutMs, options?.signal);

      try {
        let token = await ensureToken(signal);
        let res: Response;
        try {
          res = await sendAssess(token, audio, referenceText, locale, signal, options);
        } catch (err) {
          if (didTimeout() || (err instanceof Error && err.name === "TimeoutError")) {
            throw new ScoringError(
              "timeout",
              `Quá thời gian chấm phát âm (${timeoutSeconds} giây). Bản ghi vẫn được giữ — hãy bấm Chấm lại.`,
              { status: 504 },
            );
          }
          throw new ScoringError(
            "network",
            "Mất kết nối khi chấm phát âm. Bản ghi vẫn được giữ — hãy bấm Chấm lại.",
          );
        }

        // Nếu speech token hết hạn giữa chừng -> làm mới 1 lần rồi thử lại
        if (res.status === 401) {
          cachedToken = null;
          token = await ensureToken(signal);
          try {
            res = await sendAssess(token, audio, referenceText, locale, signal, options);
          } catch (err) {
            if (didTimeout() || (err instanceof Error && err.name === "TimeoutError")) {
              throw new ScoringError(
                "timeout",
                `Quá thời gian chấm phát âm (${timeoutSeconds} giây). Bản ghi vẫn được giữ — hãy bấm Chấm lại.`,
                { status: 504 },
              );
            }
            throw new ScoringError(
              "network",
              "Mất kết nối khi chấm phát âm. Bản ghi vẫn được giữ — hãy bấm Chấm lại.",
            );
          }
        }

        if (res.ok) {
          const data = (await res.json()) as {
            result: AssessmentResult;
            quota?: SpeechQuota;
            savedRecordings?: AssessmentResult["savedRecordings"];
            shadowFullComparison?: AssessmentResult["shadowFullComparison"];
          };
          if (data.quota) lastQuota = data.quota;
          currentProvider = data.result.provider;
          const merged: AssessmentResult = {
            ...data.result,
            ...(data.savedRecordings && !data.result.savedRecordings
              ? { savedRecordings: data.savedRecordings }
              : {}),
            ...(data.shadowFullComparison && !data.result.shadowFullComparison
              ? { shadowFullComparison: data.shadowFullComparison }
              : {}),
          };
          return merged;
        }

        const body = (await res.json().catch(() => null)) as ErrorResponseBody | null;
        const quota = extractQuota(body);
        if (quota) lastQuota = quota;

        if (res.status === 429) {
          if (body?.code === "rate_limited") {
            throw new ScoringError(
              "provider_error",
              body?.message ||
                "Đang có một lượt chấm phát âm khác đang xử lý. Vui lòng thử lại sau vài giây.",
              { status: 429 },
            );
          }
          throw new ScoringError(
            "quota_exceeded",
            body?.message ||
              "Bạn đã dùng hết hạn mức chấm phát âm hôm nay. Bạn vẫn có thể nghe và ghi âm bình thường.",
            { status: 429, quota },
          );
        }
        if (res.status === 504) {
          throw new ScoringError(
            "timeout",
            body?.message ||
              `Quá thời gian chấm phát âm (${timeoutSeconds} giây). Bản ghi vẫn được giữ — hãy bấm Chấm lại.`,
            { status: 504 },
          );
        }
        if (res.status === 400 || res.status === 413) {
          throw new ScoringError(
            "invalid_audio",
            body?.message || "Bản ghi âm thanh không hợp lệ.",
            { status: res.status },
          );
        }
        if (res.status === 403 && body?.code === "locked") {
          throw new ScoringError(
            "locked",
            body?.message ||
              "Chế độ Shadow không chữ đang bị khóa. Đạt ít nhất 75 điểm ở Shadow có chữ hoặc tắt khóa trong Cài đặt.",
            { status: 403 },
          );
        }
        if (res.status === 401 || res.status === 403) {
          cachedToken = null;
          throw new ScoringError("unauthorized", body?.message || "Phiên đăng nhập đã hết hạn.", {
            status: res.status,
          });
        }
        if (res.status === 503) {
          throw new ScoringError(
            "unavailable",
            body?.message || "Dịch vụ chấm phát âm hiện tạm dừng.",
            { status: 503 },
          );
        }

        throw new ScoringError(
          "provider_error",
          body?.message || "Không thể chấm phát âm lúc này. Hãy bấm Chấm lại.",
          { status: res.status },
        );
      } finally {
        cleanup();
      }
    },
  };
}
