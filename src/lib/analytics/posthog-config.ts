import type { CaptureResult, PostHogConfig } from "posthog-js";
import { EVENT_NAMES, EVENT_SCHEMA, sanitizeEventProps, type EventName } from "./catalog";
import type { TelemetryEnv } from "./env";

const allowedEvents = new Set<string>([
  ...EVENT_NAMES, "$pageview", "$pageleave", "$identify", "$set", "$create_alias",
]);

const URL_PROPERTY = /^\$.*(_url|referrer)$/;
const PERSON_PROPERTIES = new Set(["$set", "$set_once", "$unset"]);
/** Khóa SDK tự thêm không có tiền tố `$`; thiếu `token` thì PostHog từ chối cả batch. */
const SDK_PROPERTIES = new Set(["token", "distinct_id", "app_env", "app_release"]);

type Properties = Record<string, unknown>;
const isRecord = (value: unknown): value is Properties =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Cắt query và hash khỏi mọi thuộc tính URL, kể cả trong `$set`/`$set_once`: mã đăng nhập, chữ tìm kiếm không vào PostHog. */
function stripUrlProperties(properties: Properties): Properties {
  const result: Properties = {};
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === "string" && URL_PROPERTY.test(key) && value !== "$direct") {
      result[key] = value.split(/[?#]/, 1)[0];
    } else if (PERSON_PROPERTIES.has(key) && isRecord(value)) {
      result[key] = stripUrlProperties(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function stripPersonProperties(cr: CaptureResult): CaptureResult {
  const result = { ...cr };
  if (isRecord(result.$set)) result.$set = stripUrlProperties(result.$set);
  if (isRecord(result.$set_once)) result.$set_once = stripUrlProperties(result.$set_once);
  return result;
}

export function posthogBeforeSend(cr: CaptureResult | null): CaptureResult | null {
  if (!cr || !allowedEvents.has(cr.event)) return null;
  const base = stripPersonProperties(cr);
  const properties = stripUrlProperties(cr.properties ?? {});
  if (!Object.hasOwn(EVENT_SCHEMA, cr.event)) return { ...base, properties };

  // Lớp thứ hai: kiểm cả giá trị, kể cả khi ai đó gọi posthog.capture thẳng, không qua track().
  const clean = sanitizeEventProps(cr.event as EventName, properties);
  if (!clean) return null;
  const system = Object.fromEntries(Object.entries(properties).filter(([key]) =>
    (key.startsWith("$") && !PERSON_PROPERTIES.has(key)) || SDK_PROPERTIES.has(key),
  ));
  const { $set: _set, $set_once: _setOnce, ...rest } = base;
  return { ...rest, properties: { ...system, ...clean } };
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
