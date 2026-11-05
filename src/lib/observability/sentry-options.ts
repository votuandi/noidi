import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import type { TelemetryEnv } from "../analytics/env";

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    if (event.request.headers) {
      for (const key of Object.keys(event.request.headers)) {
        if (["cookie", "authorization"].includes(key.toLowerCase())) {
          delete event.request.headers[key];
        }
      }
    }
  }
  if (event.user) {
    event.user = event.user.id === undefined ? {} : { id: event.user.id };
  }
  return event;
}

export function buildSentryOptions(env: TelemetryEnv) {
  return {
    dsn: env.sentryDsn ?? undefined,
    enabled: Boolean(env.sentryDsn),
    release: env.release,
    environment: env.appEnv,
    sendDefaultPii: false as const,
    tracesSampleRate: 0,
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb: (breadcrumb: Breadcrumb): Breadcrumb | null =>
      breadcrumb.category === "console" || breadcrumb.category === "ui.input"
        ? null : breadcrumb,
  };
}
