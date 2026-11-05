import { resolveAppEnv } from "./release.mjs";

export type AppEnv = ReturnType<typeof resolveAppEnv>;
export type TelemetryEnv = {
  posthogKey: string | null;
  posthogHost: string;
  sentryDsn: string | null;
  appEnv: AppEnv;
  release: string;
};

export function getTelemetryEnv(): TelemetryEnv {
  return {
    posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY || null,
    posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST || "/ingest",
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN || null,
    appEnv: resolveAppEnv(process.env.NEXT_PUBLIC_APP_ENV),
    release: process.env.NEXT_PUBLIC_APP_RELEASE || "noidi@0.0.0+local",
  };
}

/** Đóng mặc định: bản build production chỉ mở trang dev khi chắc chắn là preview của Vercel. */
export function isDevToolsEnabled(appEnv: AppEnv, nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return appEnv === "preview" || appEnv === "development" || (appEnv === "local" && nodeEnv !== "production");
}
