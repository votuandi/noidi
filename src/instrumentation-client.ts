import * as Sentry from "@sentry/nextjs";
import { getTelemetryEnv } from "./lib/analytics/env";
import { buildPostHogConfig } from "./lib/analytics/posthog-config";
import { expectAnalytics, initAnalytics } from "./lib/analytics/track";
import { buildSentryOptions } from "./lib/observability/sentry-options";

const env = getTelemetryEnv();

try {
  if (env.sentryDsn) Sentry.init(buildSentryOptions(env));
} catch {
  // Monitoring must not prevent the application from starting.
}

const posthogKey = env.posthogKey;
if (posthogKey) {
  expectAnalytics();
  void import("posthog-js").then(({ default: posthog }) => {
    posthog.init(posthogKey, buildPostHogConfig(env));
    initAnalytics(posthog);
  }).catch(() => {
    // Analytics must not prevent the application from starting.
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
