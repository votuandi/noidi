import { describe, expect, it } from "vitest";
import { resolveAppOrigin } from "./origin";

describe("resolveAppOrigin", () => {
  it("always prefers APP_URL over the request", () => {
    expect(resolveAppOrigin("https://evil.example", { APP_URL: "https://noidi.vn/x", NODE_ENV: "production" })).toBe("https://noidi.vn");
  });
  it("uses the request origin only outside production", () => {
    expect(resolveAppOrigin("http://localhost:8050", { NODE_ENV: "development" })).toBe("http://localhost:8050");
    expect(resolveAppOrigin("http://localhost:8050", { NODE_ENV: "production" })).toBeNull();
  });
  it.each(["javascript:alert(1)", "not a url", null])("rejects %j", (origin) => {
    expect(resolveAppOrigin(origin, { NODE_ENV: "development" })).toBeNull();
  });
  it("rejects a non-http APP_URL", () => expect(resolveAppOrigin(null, { APP_URL: "ftp://x" })).toBeNull());
});
