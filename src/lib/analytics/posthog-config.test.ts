import type { CaptureResult, PostHog } from "posthog-js";
import { describe, expect, it, vi } from "vitest";
import { EVENT_NAMES } from "./catalog";
import { buildPostHogConfig, posthogBeforeSend } from "./posthog-config";

const capture = (event: string, properties: Record<string, unknown> = {}): CaptureResult =>
  ({ event, properties } as CaptureResult);

describe("PostHog privacy configuration", () => {
  it("allows only catalog and required system events", () => {
    expect(posthogBeforeSend(null)).toBeNull();
    for (const event of ["$autocapture", "$exception", "unknown"]) {
      expect(posthogBeforeSend(capture(event))).toBeNull();
    }
    for (const event of [...EVENT_NAMES, "$pageview", "$pageleave", "$identify", "$set", "$create_alias"]) {
      expect(posthogBeforeSend(capture(event))?.event).toBe(event);
    }
  });

  it("strips custom free text while preserving SDK metadata and schema properties", () => {
    const props = {
      lesson_slug: "dev-sample", lesson_version: 1, step: "listen", active_ms: 100,
      $current_url: "https://example.invalid", app_env: "local", app_release: "noidi@1+local",
    };
    const result = posthogBeforeSend(capture("step_completed", {
      ...props, transcript: "private", summary_text: "private", answer: "private", audio: "private", score: 90,
    }));
    expect(result?.properties).toEqual(props);
  });

  it("disables automatic collection and registers deployment metadata", () => {
    const config = buildPostHogConfig({
      posthogKey: "key", posthogHost: "/ingest", sentryDsn: null, appEnv: "preview", release: "noidi@1+local",
    });
    expect(config).toMatchObject({
      api_host: "/ingest", ui_host: "https://eu.posthog.com", defaults: "2026-08-30",
      autocapture: false, capture_pageview: "history_change", capture_pageleave: true,
      disable_session_recording: true, capture_heatmaps: false, capture_dead_clicks: false,
      rageclick: false, capture_exceptions: false, capture_performance: false,
      disable_surveys: true, disable_product_tours: true, disable_conversations: true,
      disable_web_experiments: true, advanced_disable_flags: true, disable_external_dependency_loading: true,
      mask_all_text: true, person_profiles: "identified_only", persistence: "localStorage+cookie",
      before_send: posthogBeforeSend,
    });
    const register = vi.fn();
    config.loaded?.({ register } as unknown as PostHog);
    expect(register).toHaveBeenCalledExactlyOnceWith({ app_env: "preview", app_release: "noidi@1+local" });
  });
});
