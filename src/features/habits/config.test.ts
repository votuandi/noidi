import { it, expect } from "vitest";
import {
  isReminderDueNow,
  parseDailyMinutes,
  parseReminderTime,
  isValidTimezone,
} from "./config";
it("kiểm tra giờ, múi giờ và phút", () => {
  expect([10, "15", 20, 16, null].map(parseDailyMinutes)).toEqual([
    10,
    15,
    20,
    null,
    null,
  ]);
  expect(
    ["20:15:30", "23:59", "24:00", "00:60"].map(parseReminderTime),
  ).toEqual(["20:15", "23:59", null, null]);
  expect(isValidTimezone("Fake/City")).toBe(false);
});
it("đổi ngày và giới hạn cửa sổ theo giờ địa phương", () => {
  const due = (timezone: string, reminderTime = "00:00") =>
    isReminderDueNow({
      timezone,
      reminderTime,
      now: new Date("2026-12-25T17:30Z"),
    });
  expect(due("Asia/Ho_Chi_Minh")).toEqual({
    due: true,
    localDate: "2026-12-26",
    localMinutes: 30,
  });
  expect(due("America/New_York")).toMatchObject({
    due: false,
    localDate: "2026-12-25",
  });
  expect(due("America/New_York", "11:30").due).toBe(false);
  expect(due("America/New_York", "12:30").due).toBe(true);
});
