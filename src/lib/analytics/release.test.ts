import { describe, expect, it } from "vitest";
import { buildRelease, resolveAppEnv } from "./release.mjs";

describe("release", () => {
  it("uses a short commit or local fallback", () => {
    expect(buildRelease("0.1.0", "abcdef1234")).toBe("noidi@0.1.0+abcdef1");
    for (const sha of [undefined, ""]) {
      expect(buildRelease("0.1.0", sha)).toBe("noidi@0.1.0+local");
    }
  });

  it("resolves deployment environments", () => {
    for (const env of ["production", "preview", "development", "local"]) {
      expect(resolveAppEnv(env)).toBe(env);
    }
    expect(resolveAppEnv(undefined)).toBe("local");
    expect(resolveAppEnv("unknown")).toBe("local");
  });
});
