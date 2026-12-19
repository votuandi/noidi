import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { SpeechProviderName } from "./types";

export const MAX_SPEECH_TOKEN_TTL_SECONDS = 600;
const MIN_SPEECH_TOKEN_TTL_SECONDS = 10;

interface SpeechTokenPayload {
  sub: string;
  prv: SpeechProviderName;
  iat: number;
  exp: number;
  jti: string;
}

function resolveSecret(secret?: string): string {
  const value = (secret ?? process.env.AUTH_SECRET ?? "").trim();
  if (!value) {
    throw new Error("Thiếu AUTH_SECRET để ký speech token.");
  }
  return value;
}

function computeSignature(encodedPayload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`speech-token.v1.${encodedPayload}`).digest();
}

export function signSpeechToken(
  input: {
    userId: string;
    provider: SpeechProviderName;
    ttlSeconds?: number;
    nowMs?: number;
  },
  secret?: string,
): { token: string; expiresAt: string; ttlSeconds: number } {
  const key = resolveSecret(secret);
  const nowMs = input.nowMs ?? Date.now();
  const ttlSeconds = Math.min(
    MAX_SPEECH_TOKEN_TTL_SECONDS,
    Math.max(MIN_SPEECH_TOKEN_TTL_SECONDS, Math.floor(input.ttlSeconds ?? MAX_SPEECH_TOKEN_TTL_SECONDS)),
  );
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;

  const payload: SpeechTokenPayload = {
    sub: input.userId,
    prv: input.provider,
    iat,
    exp,
    jti: randomBytes(8).toString("hex"),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = computeSignature(encodedPayload, key).toString("base64url");

  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    ttlSeconds,
  };
}

export type VerifySpeechTokenResult =
  | { ok: true; userId: string; provider: SpeechProviderName; exp: number }
  | { ok: false; reason: "invalid" | "expired" | "wrong_user" };

export function verifySpeechToken(
  token: string,
  expectedUserId: string,
  nowMs?: number,
  secret?: string,
): VerifySpeechTokenResult {
  if (!token || typeof token !== "string") {
    return { ok: false, reason: "invalid" };
  }

  let key: string;
  try {
    key = resolveSecret(secret);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "invalid" };
  }

  const [encodedPayload, encodedSig] = parts;
  const expectedSig = computeSignature(encodedPayload, key);
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(encodedSig, "base64url");
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    return { ok: false, reason: "invalid" };
  }

  let payload: Partial<SpeechTokenPayload>;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    (payload.prv !== "azure" && payload.prv !== "fake") ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp)
  ) {
    return { ok: false, reason: "invalid" };
  }

  if (payload.sub !== expectedUserId) {
    return { ok: false, reason: "wrong_user" };
  }

  const nowSeconds = Math.floor((nowMs ?? Date.now()) / 1000);
  if (payload.exp <= nowSeconds) {
    return { ok: false, reason: "expired" };
  }

  return {
    ok: true,
    userId: payload.sub,
    provider: payload.prv,
    exp: payload.exp,
  };
}
