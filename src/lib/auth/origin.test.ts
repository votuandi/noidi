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

  describe("Vercel Preview (VERCEL_ENV=preview)", () => {
    const previewEnv = {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "noidi-git-story-e08.vercel.app",
      VERCEL_URL: "noidi-abc123.vercel.app",
    };

    it("chấp nhận request khớp VERCEL_BRANCH_URL hoặc VERCEL_URL", () => {
      expect(resolveAppOrigin("https://noidi-git-story-e08.vercel.app", previewEnv)).toBe(
        "https://noidi-git-story-e08.vercel.app",
      );
      expect(resolveAppOrigin("https://noidi-abc123.vercel.app", previewEnv)).toBe("https://noidi-abc123.vercel.app");
    });

    it("từ chối Origin giả mạo và trả về VERCEL_BRANCH_URL", () => {
      expect(resolveAppOrigin("https://evil.example", previewEnv)).toBe("https://noidi-git-story-e08.vercel.app");
      expect(resolveAppOrigin(null, previewEnv)).toBe("https://noidi-git-story-e08.vercel.app");
    });

    it("dự phòng sang VERCEL_URL khi thiếu VERCEL_BRANCH_URL", () => {
      expect(
        resolveAppOrigin("https://evil.example", {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          VERCEL_URL: "https://noidi-abc123.vercel.app",
        }),
      ).toBe("https://noidi-abc123.vercel.app");
    });

    it("trả null khi thiếu cả VERCEL_BRANCH_URL lẫn VERCEL_URL hoặc giá trị không hợp lệ", () => {
      expect(resolveAppOrigin("https://noidi.vercel.app", { NODE_ENV: "production", VERCEL_ENV: "preview" })).toBeNull();
      expect(
        resolveAppOrigin("https://noidi.vercel.app", {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          VERCEL_URL: "http://noidi.vercel.app",
        }),
      ).toBeNull();
      expect(
        resolveAppOrigin("https://noidi.vercel.app", {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          VERCEL_URL: "user@noidi.vercel.app",
        }),
      ).toBeNull();
      expect(
        resolveAppOrigin("https://noidi.vercel.app", {
          NODE_ENV: "production",
          VERCEL_ENV: "preview",
          VERCEL_URL: "noidi.vercel.app/path",
        }),
      ).toBeNull();
    });

    it("APP_URL luôn thắng VERCEL_ENV=preview", () => {
      expect(
        resolveAppOrigin("https://noidi-abc123.vercel.app", {
          ...previewEnv,
          APP_URL: "https://staging.noidi.vn",
        }),
      ).toBe("https://staging.noidi.vn");
    });

    it("VERCEL_ENV=production không dùng VERCEL_URL khi thiếu APP_URL", () => {
      expect(
        resolveAppOrigin("https://noidi-abc123.vercel.app", {
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          VERCEL_URL: "noidi-abc123.vercel.app",
        }),
      ).toBeNull();
    });
  });
});
