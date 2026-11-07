import { afterEach, describe, expect, it, vi } from "vitest";
import { authSecret, generateCode, hmacHex, randomToken, safeEqualHex, signPayload, verifyPayload } from "./tokens";

afterEach(() => vi.unstubAllEnvs());
const secret = "s".repeat(32);

describe("tokens", () => {
  it("requires a 32+ character AUTH_SECRET", () => {
    vi.stubEnv("AUTH_SECRET", "short");
    expect(() => authSecret()).toThrow("AUTH_SECRET");
    vi.stubEnv("AUTH_SECRET", secret);
    expect(authSecret()).toBe(secret);
  });
  it("creates 43-char base64url tokens and six-digit codes", () => {
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(randomToken());
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
  it("separates HMAC purposes and compares in constant time", () => {
    expect(hmacHex("a", "x", secret)).not.toBe(hmacHex("b", "x", secret));
    expect(safeEqualHex(hmacHex("a", "x", secret), hmacHex("a", "x", secret))).toBe(true);
    expect(safeEqualHex("ab", "abcd")).toBe(false);
    expect(safeEqualHex("zz", "zz")).toBe(false);
  });
  it("verifies signed payloads and rejects tampering", () => {
    const signed = signPayload("oauth", { next: "/settings" }, secret);
    expect(verifyPayload("oauth", signed, secret)).toEqual({ next: "/settings" });
    expect(verifyPayload("other", signed, secret)).toBeNull();
    expect(verifyPayload("oauth", signed, "t".repeat(32))).toBeNull();
    const [body, mac] = signed.split(".");
    const forged = Buffer.from(JSON.stringify({ next: "//evil.com" })).toString("base64url");
    expect(verifyPayload("oauth", `${forged}.${mac}`, secret)).toBeNull();
    expect(verifyPayload("oauth", `${body}.${mac}.x`, secret)).toBeNull();
    expect(verifyPayload("oauth", undefined, secret)).toBeNull();
  });
});
