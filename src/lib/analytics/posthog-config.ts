import type { CaptureResult, PostHogConfig } from "posthog-js";
import { EVENT_NAMES, EVENT_SCHEMA, type EventName } from "./catalog";
import type { TelemetryEnv } from "./env";

const allowedEvents = new Set<string>([
  ...EVENT_NAMES, "$pageview", "$pageleave", "$identify", "$set", "$create_alias",
]);

export function posthogBeforeSend(cr: CaptureResult | null): CaptureResult | null {
  if (!cr || !allowedEvents.has(cr.event)) return null;
  if (Object.hasOwn(EVENT_SCHEMA, cr.event)) {
    const schema = EVENT_SCHEMA[cr.event as EventName];
    return {
      ...cr,
      properties: Object.fromEntries(Object.entries(cr.properties).filter(([key]) =>
        key.startsWith("$") || key === "app_env" || key === "app_release" || Object.hasOwn(schema, key),
      )),
    };
  }
  return cr;
}

export function buildPostHogConfig(env: TelemetryEnv): Partial<PostHogConfig> {
  return {
    api_host: env.posthogHost,
    ui_host: "https://eu.posthog.com",
    defaults: "2026-08-30",
    autocapture: false,
    capture_pageview: "history_change",
    capture_pageleave: true,
    disable_session_recording: true,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    rageclick: false,
    capture_exceptions: false,
    capture_performance: false,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    mask_all_text: true,
    person_profiles: "identified_only",
    persistence: "localStorage+cookie",
    before_send: posthogBeforeSend,
    loaded: (ph) => ph.register({ app_env: env.appEnv, app_release: env.release }),
  };
}
