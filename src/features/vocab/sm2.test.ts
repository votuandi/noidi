import { expect, it } from "vitest";
import { computeSm2Review, formatDueBadge, formatNextInterval, isSm2Rating } from "./sm2";

const now = new Date(0);
it.each([
  ["again", 0, 2.3, 0], ["hard", 0, 2.35, 1], ["good", 0, 2.5, 1], ["easy", 0, 2.65, 4],
  ["again", 6, 2.3, 0], ["hard", 6, 2.35, 7], ["good", 6, 2.5, 15], ["easy", 6, 2.65, 20],
  ["good", 1, 2.5, 6],
] as const)("reviews %s after %i days", (rating, intervalDays, ease, days) => {
  expect(isSm2Rating(rating)).toBe(true);
  const result = computeSm2Review({ ease: 2.5, intervalDays }, rating, now);
  expect(result).toEqual({ ease, intervalDays: days, dueAt: new Date(days * 86400000 || 600000) });
  expect(formatNextInterval(result)).toBe(days ? days + " ngày" : "10 phút");
});

it("clamps inputs and results", () => {
  expect(isSm2Rating("other")).toBe(false);
  expect(computeSm2Review({ ease: 0, intervalDays: -2 }, "hard")).toMatchObject({ ease: 1.3, intervalDays: 1 });
  expect(computeSm2Review({ ease: 4, intervalDays: 200 }, "easy")).toMatchObject({ ease: 3, intervalDays: 365 });
  expect(computeSm2Review({ ease: NaN, intervalDays: Infinity }, "good")).toMatchObject({ ease: 2.5, intervalDays: 1 });
});

it.each([[0, "Cần ôn"], [1, "Ôn sau 1 phút"], [3600, "Ôn sau 1 giờ"], [86400, "Ôn sau 1 ngày"]])("formats %i seconds", (seconds, label) => {
  expect(formatDueBadge(new Date(seconds * 1000).toISOString(), now)).toEqual({ isDue: !seconds, label });
});
