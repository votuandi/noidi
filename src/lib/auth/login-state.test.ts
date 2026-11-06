import { describe, expect, it } from "vitest";
import { loginErrorFromParam, mapSendError, normalizeCode, normalizeEmail } from "./login-state";

describe("login input", () => {
  it("normalizes email", () => expect(normalizeEmail(" A@B.co ")).toBe("a@b.co"));
  it.each(["a@b", "a b@c.d", null, "a".repeat(250) + "@b.co"])("rejects email %s", (raw) => expect(normalizeEmail(raw)).toBeNull());
  it("removes whitespace from a six-digit code", () => expect(normalizeCode("12 34 56")).toBe("123456"));
  it.each(["12345", "abcdef", null])("rejects code %s", (raw) => expect(normalizeCode(raw)).toBeNull());
  it.each([{ status: 429 }, { code: "over_email_send_rate_limit" }])("maps rate limiting", (error) => expect(mapSendError(error)).toBe("rate-limited"));
  it("maps other send errors", () => expect(mapSendError({ status: 500 })).toBe("send-failed"));
  it.each(["link", "google", "google-unavailable", "config"])("accepts URL error %s", (error) => expect(loginErrorFromParam(error)).toBe(error));
  it.each(["invalid-code", "x", undefined])("ignores URL error %s", (error) => expect(loginErrorFromParam(error)).toBeNull());
});
