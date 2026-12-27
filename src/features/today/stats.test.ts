import { describe, expect, it } from "vitest";
import {
  computeGoalProgressPercent,
  computeTodaySessionSharePercent,
  parseLessonSessionBody,
  parseSessionSource,
} from "./stats";

describe("parseSessionSource", () => {
  it("giữ nguyên today và library, mọi giá trị khác về other", () => {
    expect(parseSessionSource("today")).toBe("today");
    expect(parseSessionSource("library")).toBe("library");
    expect(parseSessionSource("other")).toBe("other");
    expect(parseSessionSource("unknown")).toBe("other");
    expect(parseSessionSource(undefined)).toBe("other");
    expect(parseSessionSource(null)).toBe("other");
    expect(parseSessionSource(123)).toBe("other");
  });
});

describe("parseLessonSessionBody", () => {
  it("chấp nhận JSON hợp lệ với đúng 2 khóa slug và source", () => {
    expect(
      parseLessonSessionBody(JSON.stringify({ slug: "daily-standup", source: "today" })),
    ).toEqual({ slug: "daily-standup", source: "today" });
    expect(
      parseLessonSessionBody(JSON.stringify({ slug: "client-call-1", source: "library" })),
    ).toEqual({ slug: "client-call-1", source: "library" });
  });

  it("từ chối JSON lỗi, khóa thừa, source lạ hoặc slug sai dạng", () => {
    expect(parseLessonSessionBody("{bad json")).toBeNull();
    expect(parseLessonSessionBody("[]")).toBeNull();
    expect(
      parseLessonSessionBody(
        JSON.stringify({ slug: "daily-standup", source: "today", extra: true }),
      ),
    ).toBeNull();
    expect(
      parseLessonSessionBody(JSON.stringify({ slug: "daily-standup", source: "email" })),
    ).toBeNull();
    expect(
      parseLessonSessionBody(JSON.stringify({ slug: "Bad_Slug!", source: "today" })),
    ).toBeNull();
    expect(
      parseLessonSessionBody(
        JSON.stringify({ slug: "a".repeat(81), source: "today" }),
      ),
    ).toBeNull();
  });
});

describe("computeTodaySessionSharePercent", () => {
  it("trả null khi totalSessions <= 0 và kẹp trong [0, 100]", () => {
    expect(computeTodaySessionSharePercent(0, 0)).toBeNull();
    expect(computeTodaySessionSharePercent(5, -1)).toBeNull();
    expect(computeTodaySessionSharePercent(7, 10)).toBe(70);
    expect(computeTodaySessionSharePercent(2, 3)).toBe(67);
    expect(computeTodaySessionSharePercent(15, 10)).toBe(100);
    expect(computeTodaySessionSharePercent(-2, 10)).toBe(0);
  });
});

describe("computeGoalProgressPercent", () => {
  it("tính % kẹp [0, 100] và fallback mục tiêu 15 phút nếu <= 0", () => {
    expect(computeGoalProgressPercent(5, 15)).toBe(33);
    expect(computeGoalProgressPercent(15, 15)).toBe(100);
    expect(computeGoalProgressPercent(25, 15)).toBe(100);
    expect(computeGoalProgressPercent(-3, 15)).toBe(0);
    expect(computeGoalProgressPercent(15, 0)).toBe(100);
  });
});
