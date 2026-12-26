import { expect, it } from "vitest";
import {
  computeBetaMetrics,
  diffCalendarDays,
  filterAndSortLearners,
  formatVnDateString,
  isInactiveForDays,
  maskEmailForAudit,
  normalizeEmailConfirm,
  sanitizeAuditReason,
} from "./learners-metrics";

it("uses Vietnamese calendar dates and inclusive inactivity thresholds", () => {
  expect(formatVnDateString(new Date("2024-02-29T17:00Z"))).toBe("2024-03-01");
  expect(diffCalendarDays("2024-02-28", "2024-03-01")).toBe(2);
  expect(isInactiveForDays(null, "2024-03-01")).toBe(true);
  expect(isInactiveForDays("2024-02-28", "2024-03-01")).toBe(false);
  expect(isInactiveForDays("2024-02-27", "2024-03-01")).toBe(true);
});

it("masks local parts, normalizes confirmations, and scrubs target email from audit reason", () => {
  expect(maskEmailForAudit("a@test.com")).toBe("*@test.com");
  expect(maskEmailForAudit("abc@test.com")).toBe("a***@test.com");
  expect(normalizeEmailConfirm(" Ana@TEST.com ")).toBe("ana@test.com");
  expect(
    sanitizeAuditReason("Yêu cầu từ Learner+1@Test.COM qua email", "learner+1@test.com"),
  ).toBe("Yêu cầu từ l***@test.com qua email");
  expect(sanitizeAuditReason(null, "learner@test.com")).toBeNull();
});

it("distinguishes an empty cohort from zero retention", () => {
  const users = [{ id: "a", signupDate: "2026-01-01" }];
  expect(computeBetaMetrics(users, [], "2026-01-07")).toMatchObject({
    day7RetentionPercent: null,
    avgMinutes7d: 0,
  });
  expect(computeBetaMetrics(users, [], "2026-01-08").day7RetentionPercent).toBe(0);
});

it("counts days 7 and 10 once per learner, excludes day 6 and averages only the last seven days", () => {
  const users = ["a", "b", "c"].map((id) => ({ id, signupDate: "2026-01-01" }));
  const row = (userId: string, day: string, minutes: number, hasActivity = true) => ({
    userId,
    date: "2026-01-" + day,
    minutes,
    hasActivity,
  });
  expect(
    computeBetaMetrics(
      users,
      [
        row("a", "07", 10),
        row("a", "10", 0, false),
        row("b", "08", 20),
        row("b", "09", 5),
        row("b", "15", 10),
        row("c", "11", 0),
      ],
      "2026-01-15",
    ),
  ).toEqual({
    day7EligibleCount: 3,
    day7RetainedCount: 2,
    day7RetentionPercent: 67,
    activeLearners7d: 2,
    totalMinutes7d: 15,
    avgMinutes7d: 8,
  });
});

it("filters and sorts without mutating the source", () => {
  const a = {
    id: "a",
    joinedAt: "2025-01-01",
    listenLevel: null,
    speakLevel: null,
    isAdmin: false,
    lastActiveDate: null,
    minutes7d: 2,
    lessonsDone: 0,
    inactive3d: true,
    email: "a@example.org",
  };
  const b = {
    ...a,
    id: "b",
    email: "b@example.org",
    minutes7d: 10,
    inactive3d: false,
    lastActiveDate: "2026-01-01",
  };
  const rows = [a, b];
  const options = { filter: "all", query: "", sortBy: "lastActiveAt", sortDir: "desc" } as const;
  expect(filterAndSortLearners(rows, options)).toEqual([b, a]);
  expect(filterAndSortLearners(rows, { ...options, sortDir: "asc" })).toEqual([a, b]);
  expect(filterAndSortLearners(rows, { ...options, filter: "inactive3d" })).toEqual([a]);
  expect(filterAndSortLearners(rows, { ...options, query: " B@EX" })).toEqual([b]);
  expect(filterAndSortLearners(rows, { ...options, sortBy: "minutes7d" })).toEqual([b, a]);
  expect(rows).toEqual([a, b]);
});
