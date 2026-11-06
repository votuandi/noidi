import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import type { TelemetryEnv } from "../analytics/env";

export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    // Auth links carry live token_hash/code values in the query string.
    delete event.request.query_string;
    if (event.request.url) event.request.url = stripQuery(event.request.url);
    if (event.request.headers) {
      for (const key of Object.keys(event.request.headers)) {
        if (["cookie", "authorization", "referer"].includes(key.toLowerCase())) {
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

const stripQuery = (url: string) => url.split(/[?#]/, 1)[0];

/** Navigation and fetch/xhr breadcrumbs carry URLs; auth links put live tokens in their query. */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === "console" || breadcrumb.category === "ui.input") return null;
  const data = breadcrumb.data;
  if (data) {
    for (const key of ["url", "from", "to"]) {
      if (typeof data[key] === "string") data[key] = stripQuery(data[key]);
    }
  }
  return breadcrumb;
}

export function buildSentryOptions(env: TelemetryEnv) {
  return {
    dsn: env.sentryDsn ?? undefined,
    enabled: Boolean(env.sentryDsn),
    release: env.release,
    environment: env.appEnv,
    sendDefaultPii: false as const,
    beforeSend: scrubSentryEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
