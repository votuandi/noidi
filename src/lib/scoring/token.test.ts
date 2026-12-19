import { describe, expect, it } from "vitest";
import { MAX_SPEECH_TOKEN_TTL_SECONDS, signSpeechToken, verifySpeechToken } from "./token";

const SECRET = "test-auth-secret-32-chars-minimum-value";

describe("speech token HMAC-SHA256", () => {
  it("ký và xác thực hợp lệ, luôn ép TTL ≤ 600 s", () => {
    const now = 1_700_000_000_000;
    const signed = signSpeechToken(
      { userId: "user-1", provider: "azure", ttlSeconds: 3600, nowMs: now },
      SECRET,
    );

    expect(signed.ttlSeconds).toBe(MAX_SPEECH_TOKEN_TTL_SECONDS);
    expect(signed.expiresAt).toBe(new Date(now + 600_000).toISOString());

    const verified = verifySpeechToken(signed.token, "user-1", now + 10_000, SECRET);
    expect(verified).toEqual({
      ok: true,
      userId: "user-1",
      provider: "azure",
      exp: Math.floor(now / 1000) + 600,
    });
  });

  it("từ chối token đã hết hạn", () => {
    const now = 1_700_000_000_000;
    const signed = signSpeechToken(
      { userId: "user-1", provider: "fake", ttlSeconds: 60, nowMs: now },
      SECRET,
    );

    expect(verifySpeechToken(signed.token, "user-1", now + 61_000, SECRET)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("từ chối token sai user hoặc bị sửa chữ ký", () => {
    const now = 1_700_000_000_000;
    const signed = signSpeechToken(
      { userId: "user-1", provider: "azure", ttlSeconds: 120, nowMs: now },
      SECRET,
    );

    expect(verifySpeechToken(signed.token, "user-2", now + 1000, SECRET)).toEqual({
      ok: false,
      reason: "wrong_user",
    });

    const tampered = `${signed.token.slice(0, -2)}AA`;
    expect(verifySpeechToken(tampered, "user-1", now + 1000, SECRET)).toEqual({
      ok: false,
      reason: "invalid",
    });

    expect(verifySpeechToken(signed.token, "user-1", now + 1000, "wrong-secret")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
