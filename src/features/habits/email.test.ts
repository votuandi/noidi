import { it, expect } from "vitest";
import { buildReminderEmail } from "./email";
it("escape tên bài, bỏ thông tin truy vấn", () => {
  const params = {
    appOrigin: "https://example.com/?token=private",
    lesson: { slug: "abc", title: "<b>A & B" },
    dailyGoalMinutes: 15,
    todayMinutes: 3,
    streakDays: 2,
  };
  const { html, text } = buildReminderEmail(params);
  expect(html).toContain("&lt;b&gt;A &amp; B");
  expect(text).toContain("/lesson/abc/learn");
  expect(html + text).not.toContain("token");
  expect(buildReminderEmail({ ...params, lesson: null }).text).toContain(
    "/library",
  );
});
