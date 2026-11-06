import { describe, expect, it } from "vitest";
import { adminCopy, formatAdminDate } from "./admin";

describe("formatAdminDate", () => {
  it("hiện ngày trước giờ, theo giờ Việt Nam", () => {
    expect(formatAdminDate(new Date("2026-11-06T02:30:00Z"))).toBe("06/11/2026 09:30");
    expect(formatAdminDate("2026-11-05T17:05:00Z")).toBe("06/11/2026 00:05");
  });

  it("ngày không hợp lệ thì hiện dấu thiếu", () => {
    expect(formatAdminDate("not a date")).toBe(adminCopy.missing);
  });
});
