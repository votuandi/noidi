import { beforeEach, describe, expect, it, vi } from "vitest";

const { systemMock, dbOneMock, dbQueryMock } = vi.hoisted(() => {
  const dbOneMock = vi.fn();
  const dbQueryMock = vi.fn();
  const systemMock = vi.fn(async (fn: (db: { one: typeof dbOneMock; query: typeof dbQueryMock }) => unknown) =>
    fn({ one: dbOneMock, query: dbQueryMock }),
  );
  return { systemMock, dbOneMock, dbQueryMock };
});

vi.mock("../db/pool", () => ({
  system: systemMock,
}));

import {
  buildSpeechQuota,
  getActiveSpeechConfig,
  getLocalDateString,
  getUserSpeechQuota,
  recordSpeechUsage,
} from "./quota";

describe("speech quota helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tính ngày theo múi giờ và fallback về Asia/Ho_Chi_Minh nếu múi giờ sai", () => {
    const instant = new Date("2026-12-19T18:30:00.000Z"); // 01:30 ngày 20/12 ở VN
    expect(getLocalDateString("Asia/Ho_Chi_Minh", instant)).toBe("2026-12-20");
    expect(getLocalDateString("UTC", instant)).toBe("2026-12-19");
    expect(getLocalDateString("Invalid/Zone", instant)).toBe("2026-12-20");
  });

  it("tính đúng remainingSeconds và cờ exceeded", () => {
    expect(buildSpeechQuota(12.5, 30)).toEqual({
      usedSeconds: 12.5,
      dailyLimitSeconds: 30,
      remainingSeconds: 17.5,
      exceeded: false,
    });
    expect(buildSpeechQuota(30, 30)).toEqual({
      usedSeconds: 30,
      dailyLimitSeconds: 30,
      remainingSeconds: 0,
      exceeded: true,
    });
    expect(buildSpeechQuota(0, 0)).toEqual({
      usedSeconds: 0,
      dailyLimitSeconds: 0,
      remainingSeconds: 0,
      exceeded: true,
    });
  });

  it("đọc cấu hình speech từ ai_setting và chặn fake khi NOIDI_SPEECH_FAKE != 1", async () => {
    dbOneMock.mockResolvedValueOnce({ speech_provider: "fake", speech_daily_limit_seconds: 60 });
    const cfg = await getActiveSpeechConfig({ NOIDI_SPEECH_FAKE: "0" });
    expect(cfg).toEqual({ provider: "azure", dailyLimitSeconds: 60 });

    dbOneMock.mockResolvedValueOnce({ speech_provider: "fake", speech_daily_limit_seconds: 45 });
    const cfgFake = await getActiveSpeechConfig({ NOIDI_SPEECH_FAKE: "1" });
    expect(cfgFake).toEqual({ provider: "fake", dailyLimitSeconds: 45 });
  });

  it("truy vấn quota trong ngày và ghi speech_usage_log qua system()", async () => {
    dbOneMock.mockResolvedValueOnce({ used_seconds: "18.25" });
    const quota = await getUserSpeechQuota(
      "user-1",
      "Asia/Ho_Chi_Minh",
      30,
      new Date("2026-12-19T10:00:00.000Z"),
    );
    expect(quota).toEqual({
      usedSeconds: 18.25,
      dailyLimitSeconds: 30,
      remainingSeconds: 11.75,
      exceeded: false,
    });

    await recordSpeechUsage({
      userId: "user-1",
      usageDate: "2026-12-19",
      provider: "azure",
      audioSeconds: 2.345,
      latencyMs: 510.7,
      status: "ok",
    });
    expect(dbQueryMock).toHaveBeenCalledWith(
      expect.stringContaining("insert into public.speech_usage_log"),
      ["user-1", "2026-12-19", "azure", 2.35, 511, "ok"],
    );
  });
});
