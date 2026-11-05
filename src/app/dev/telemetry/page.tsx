import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTelemetryEnv, isDevToolsEnabled } from "@/lib/analytics/env";
import { TelemetryPanel } from "./telemetry-panel";

export const metadata: Metadata = {
  title: "Công cụ đo lường · NóiĐi",
  robots: { index: false },
};

export default function TelemetryPage() {
  const env = getTelemetryEnv();
  if (!isDevToolsEnabled(env.appEnv)) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-5 py-12 sm:px-8">
      <header className="flex flex-col gap-4">
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink">Công cụ đo lường</h1>
        <p className="text-base text-ink-soft">Chỉ có ở môi trường thử. Bắn sự kiện mẫu lên PostHog và gây lỗi thử để kiểm tra Sentry.</p>
      </header>
      <TelemetryPanel release={env.release} appEnv={env.appEnv} sentryEnabled={Boolean(env.sentryDsn)} />
    </main>
  );
}
