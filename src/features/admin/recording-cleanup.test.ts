import { describe, expect, it } from "vitest";
import { resolveCleanupStatus } from "./recording-cleanup";

const startedAt = "2026-12-26T19:00:00.000Z";
const after = (minutes: number) => Date.parse(startedAt) + minutes * 60_000;

describe("resolveCleanupStatus", () => {
  it("running tới 10 phút vẫn là đang chạy, quá 10 phút là lỗi", () => {
    expect(resolveCleanupStatus("running", startedAt, after(10))).toEqual({ status: "running", interrupted: false });
    expect(resolveCleanupStatus("running", startedAt, after(10) + 1)).toEqual({ status: "error", interrupted: true });
  });
  it.each(["ok", "error"] as const)("giữ nguyên %s dù đã lâu", (status) => {
    expect(resolveCleanupStatus(status, startedAt, after(5000))).toEqual({ status, interrupted: false });
  });
});
