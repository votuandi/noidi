import type { CaptureResult, PostHogConfig } from "posthog-js";
import { EVENT_NAMES, EVENT_SCHEMA, sanitizeEventProps, type EventName } from "./catalog";
import type { TelemetryEnv } from "./env";

const allowedEvents = new Set<string>([
  ...EVENT_NAMES, "$pageview", "$pageleave", "$identify", "$set", "$create_alias",
]);

const URL_PROPERTIES = ["$current_url", "$referrer", "$initial_current_url", "$initial_referrer", "$session_entry_url"];
const PERSON_PROPERTIES = new Set(["$set", "$set_once", "$unset"]);

/** Cắt query và hash: mã đăng nhập, chữ tìm kiếm không được vào PostHog. */
function stripUrlProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const result = { ...properties };
  for (const key of URL_PROPERTIES) {
    const value = result[key];
    if (typeof value === "string") result[key] = value.split(/[?#]/, 1)[0];
  }
  return result;
}

export function posthogBeforeSend(cr: CaptureResult | null): CaptureResult | null {
  if (!cr || !allowedEvents.has(cr.event)) return null;
  const properties = stripUrlProperties(cr.properties ?? {});
  if (!Object.hasOwn(EVENT_SCHEMA, cr.event)) return { ...cr, properties };

  // Lớp thứ hai: kiểm cả giá trị, kể cả khi ai đó gọi posthog.capture thẳng, không qua track().
  const clean = sanitizeEventProps(cr.event as EventName, properties);
  if (!clean) return null;
  const system = Object.fromEntries(Object.entries(properties).filter(([key]) =>
    (key.startsWith("$") && !PERSON_PROPERTIES.has(key)) || key === "app_env" || key === "app_release",
  ));
  return { ...cr, properties: { ...system, ...clean } };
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
