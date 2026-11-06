import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import type { TelemetryEnv } from "../analytics/env";
import { buildSentryOptions, scrubSentryEvent } from "./sentry-options";

const env: TelemetryEnv = {
  posthogKey: null, posthogHost: "/ingest", sentryDsn: null,
  release: "noidi@0.1.0+abcdef1", appEnv: "preview",
};

describe("Sentry options", () => {
  it("disables collection without a DSN and preserves release and environment", () => {
    expect(buildSentryOptions(env)).toMatchObject({
      dsn: undefined, enabled: false, release: env.release,
      environment: "preview", sendDefaultPii: false,
    });
    // tracesSampleRate: 0 vẫn bật span trong Sentry (chỉ kiểm != null) — khóa phải vắng hẳn.
    expect("tracesSampleRate" in buildSentryOptions(env)).toBe(false);
    expect(buildSentryOptions({ ...env, sentryDsn: "https://public@example.com/1" }))
      .toMatchObject({ enabled: true, dsn: "https://public@example.com/1" });
  });

  it("removes sensitive request fields and retains only the user id", () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        url: "https://example.com/auth/confirm?token_hash=secret#frag", query_string: "token_hash=secret",
        data: "answer", cookies: { session: "secret" },
        headers: { Cookie: "secret", AUTHORIZATION: "Bearer secret", Referer: "https://example.com/?code=secret", accept: "text/html" },
      },
      user: { id: "uuid", email: "private@example.com", username: "private", ip_address: "1.2.3.4" },
    };
    expect(buildSentryOptions(env).beforeSend(event)).toEqual({
      type: undefined,
      request: { url: "https://example.com/auth/confirm", headers: { accept: "text/html" } },
      user: { id: "uuid" },
    });
    expect(scrubSentryEvent({ type: undefined, user: { email: "private@example.com" } }))
      .toEqual({ type: undefined, user: {} });
    expect(scrubSentryEvent({ type: undefined })).toEqual({ type: undefined });
  });

  it("drops console and input breadcrumbs while retaining navigation", () => {
    const { beforeBreadcrumb } = buildSentryOptions(env);
    expect(beforeBreadcrumb({ category: "console", message: "private" })).toBeNull();
    expect(beforeBreadcrumb({ category: "ui.input" })).toBeNull();
    const navigation = { category: "navigation", data: { to: "/dev/telemetry" } };
    expect(beforeBreadcrumb(navigation)).toBe(navigation);
    expect(beforeBreadcrumb({ category: "navigation", data: { from: "/auth/confirm?token_hash=secret", to: "/settings#x" } }))
      .toEqual({ category: "navigation", data: { from: "/auth/confirm", to: "/settings" } });
    expect(beforeBreadcrumb({ category: "fetch", data: { url: "https://example.com/auth/v1/verify?token=secret", method: "POST" } }))
      .toEqual({ category: "fetch", data: { url: "https://example.com/auth/v1/verify", method: "POST" } });
  });
});
