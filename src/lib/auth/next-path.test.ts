import { describe, expect, it } from "vitest";
import { DEFAULT_NEXT_PATH, safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("mặc định chuyển về /today", () => {
    expect(DEFAULT_NEXT_PATH).toBe("/today");
  });
  it.each([
    ["/settings", "/settings"],
    ["/admin?x=1", "/admin?x=1"],
    ["http://127.0.0.1:8050/admin?a=1", "/admin?a=1"],
  ])("keeps an internal path from %s", (raw, expected) => {
    expect(safeNextPath(raw)).toBe(expected);
  });
  it.each(["//evil.com", "/\\evil.com", "\\\\evil.com", "javascript:alert(1)", "%2F%2Fevil.com", "/login?next=/x", "/auth/confirm", undefined, "", 123, "a".repeat(600)])("uses the default for %s", (raw) => {
    expect(safeNextPath(raw)).toBe(DEFAULT_NEXT_PATH);
  });
  it.each(["https:evil.com", "https://evil.com//evil.com", "/a/../auth/confirm", "/a/../login", "/settings#secret"])("always stays on the request origin for %s", (raw) => {
    const result = safeNextPath(raw);
    expect(new URL(result, "http://localhost:8050").origin).toBe("http://localhost:8050");
    expect(result).not.toContain("#");
  });
});
