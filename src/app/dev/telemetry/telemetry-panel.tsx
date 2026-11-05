"use client";

import { CircleCheck, CircleOff } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { EVENT_NAMES } from "@/lib/analytics/catalog";
import type { AppEnv } from "@/lib/analytics/env";
import { isAnalyticsEnabled, track } from "@/lib/analytics/track";
import { ABANDONED_SESSION, FULL_SESSION, sampleEvent, type SampleEvent } from "./samples";

// Instrumentation initializes synchronously before hydration; its state is then stable.
const subscribe = () => () => {};
const serverSnapshot = () => false;

function TelemetryStatus({ enabled }: { enabled: boolean }) {
  const Icon = enabled ? CircleCheck : CircleOff;
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className={`size-4 ${enabled ? "text-azure" : "text-ink-soft"}`} aria-hidden="true" />
      {enabled ? "Đang bật" : "Chưa cấu hình"}
    </span>
  );
}

export function TelemetryPanel({ release, appEnv, sentryEnabled }: {
  release: string;
  appEnv: AppEnv;
  sentryEnabled: boolean;
}) {
  const analyticsEnabled = useSyncExternalStore(subscribe, isAnalyticsEnabled, serverSnapshot);
  const [result, setResult] = useState("");

  function sendEvent(event: SampleEvent) {
    track(event.name, event.props);
  }

  function sendSession(events: SampleEvent[], completed: boolean) {
    events.forEach(sendEvent);
    setResult(completed
      ? `Đã gửi phiên học trọn vẹn (${events.length} sự kiện)`
      : `Đã gửi phiên bỏ dở (${events.length} sự kiện)`);
  }

  async function causeServerError() {
    try {
      const response = await fetch("/dev/telemetry/server-error", { method: "POST" });
      setResult(response.status === 500
        ? "Đã gây lỗi server — xem Sentry"
        : `Server trả ${response.status}, không gây được lỗi`);
    } catch {
      setResult("Server trả 0, không gây được lỗi");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 rounded-3xl bg-mist p-6">
        <dt className="text-sm text-ink-soft">PostHog</dt>
        <dd className="font-semibold text-ink"><TelemetryStatus enabled={analyticsEnabled} /></dd>
        <dt className="text-sm text-ink-soft">Sentry</dt>
        <dd className="font-semibold text-ink"><TelemetryStatus enabled={sentryEnabled} /></dd>
        <dt className="text-sm text-ink-soft">Phiên bản</dt>
        <dd className="min-w-0 break-all font-mono text-sm font-semibold text-ink">{release}</dd>
        <dt className="text-sm text-ink-soft">Môi trường</dt>
        <dd className="font-semibold text-ink">{appEnv}</dd>
      </dl>

      <section aria-labelledby="sample-events" className="flex flex-col gap-4">
        <h2 id="sample-events" className="font-display text-2xl font-bold text-ink">Sự kiện mẫu</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {EVENT_NAMES.map((name) => (
            <Button key={name} tone="mist" disabled={!analyticsEnabled} className="w-full font-mono text-sm" onClick={() => {
              sendEvent(sampleEvent(name));
              setResult(`Đã gửi ${name}`);
            }}>{name}</Button>
          ))}
          <Button tone="blue" disabled={!analyticsEnabled} className="w-full" onClick={() => sendSession(FULL_SESSION, true)}>Gửi phiên học trọn vẹn</Button>
          <Button tone="blue" disabled={!analyticsEnabled} className="w-full" onClick={() => sendSession(ABANDONED_SESSION, false)}>Gửi phiên bỏ dở sau bước nghe</Button>
        </div>
        {!analyticsEnabled ? <p className="text-sm text-ink-soft">Thêm NEXT_PUBLIC_POSTHOG_KEY vào .env.local để bật.</p> : null}
      </section>

      <section aria-labelledby="sample-errors" className="flex flex-col gap-4">
        <h2 id="sample-errors" className="font-display text-2xl font-bold text-ink">Lỗi thử</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Button tone="ink" className="w-full" onClick={() => {
            setResult("Đã gây lỗi client — xem Sentry");
            throw new Error("NóiĐi: lỗi client thử từ /dev/telemetry");
          }}>Gây lỗi client</Button>
          <Button tone="ink" className="w-full" onClick={causeServerError}>Gây lỗi server</Button>
        </div>
      </section>
      <p role="status" aria-live="polite" className="min-h-6 text-sm text-ink-soft">{result}</p>
    </div>
  );
}
