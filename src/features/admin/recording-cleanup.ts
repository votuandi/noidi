export type CleanupStatus = "running" | "ok" | "error";

const STALE_RUNNING_MS = 10 * 60 * 1000;

/** Job bị ngắt giữa chừng để lại dòng "running" mãi mãi; quá 10 phút thì coi là lỗi. */
export function resolveCleanupStatus(
  status: CleanupStatus,
  startedAt: string,
  nowMs = Date.now(),
): { status: CleanupStatus; interrupted: boolean } {
  const interrupted = status === "running" && nowMs - Date.parse(startedAt) > STALE_RUNNING_MS;
  return { status: interrupted ? "error" : status, interrupted };
}
