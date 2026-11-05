import { getTelemetryEnv, isDevToolsEnabled } from "@/lib/analytics/env";

export function POST() {
  if (!isDevToolsEnabled(getTelemetryEnv().appEnv)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  throw new Error("NóiĐi: lỗi server thử từ /dev/telemetry");
}
