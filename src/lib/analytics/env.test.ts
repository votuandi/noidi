import { afterEach, describe, expect, it, vi } from "vitest";
import { getTelemetryEnv, isDevToolsEnabled } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("telemetry environment", () => {
  it("disables unconfigured clients and supplies defaults", () => {
    for (const key of ["POSTHOG_KEY", "POSTHOG_HOST", "SENTRY_DSN", "APP_ENV", "APP_RELEASE"]) {
      vi.stubEnv(`NEXT_PUBLIC_${key}`, "");
    }
    expect(getTelemetryEnv()).toEqual({
      posthogKey: null, posthogHost: "/ingest", sentryDsn: null,
      appEnv: "local", release: "noidi@0.0.0+local",
    });
  });

  it("reads configured public values", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "/custom");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://example.invalid/1");
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_APP_RELEASE", "noidi@1+abcdef1");
    expect(getTelemetryEnv()).toEqual({
      posthogKey: "phc_test", posthogHost: "/custom", sentryDsn: "https://example.invalid/1",
      appEnv: "preview", release: "noidi@1+abcdef1",
    });
  });

  it.each([
    ["production", "development", false], ["production", "production", false],
    ["preview", "development", true], ["preview", "production", true],
    ["development", "development", true], ["development", "production", true],
    ["local", "development", true], ["local", "production", false],
  ] as const)("dev tools for appEnv=%s, NODE_ENV=%s → %s", (appEnv, nodeEnv, expected) => {
    expect(isDevToolsEnabled(appEnv, nodeEnv)).toBe(expected);
  });
});
