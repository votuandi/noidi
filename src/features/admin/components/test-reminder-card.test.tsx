import { it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TestReminderCard } from "./test-reminder-card";
it("hiển thị thống kê và địa chỉ admin nhận thử", () => {
  const html = renderToStaticMarkup(
    <TestReminderCard
      email="admin@example.com"
      totalSent={7}
      pushSent={4}
      emailSent={3}
    />,
  );
  expect(html).toContain(">7<");
  expect(html).toContain("Đẩy: 4 · Email: 3");
  expect(html).toContain("admin@example.com");
  expect(html).toContain("Gửi nhắc thử");
  expect(html).toContain('aria-live="polite"');
});
