import * as Sentry from "@sentry/nextjs";
import { getTelemetryEnv } from "./lib/analytics/env";
import { buildSentryOptions } from "./lib/observability/sentry-options";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init(buildSentryOptions(getTelemetryEnv()));
  }
}

export const onRequestError = Sentry.captureRequestError;
