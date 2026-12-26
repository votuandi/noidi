import { it, vi, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HabitSettingsCard } from "./habit-settings-card";
vi.mock("./actions", () => ({}));
vi.mock(
  "@/components/ui/button",
  () => import("../../../components/ui/button"),
);
vi.mock("@/content/habits", () => import("../../../content/habits"));
vi.mock(
  "@/features/habits/config",
  () => import("../../../features/habits/config"),
);
it("hiển thị mục tiêu, giờ, múi giờ riêng và trạng thái nhắc", () => {
  const html = renderToStaticMarkup(
    <HabitSettingsCard
      subscriptionCount={2}
      initial={{
        dailyMinutes: 20,
        timezone: "Asia/Bangkok",
        reminderTime: "08:30",
        reminderEnabled: true,
      }}
    />,
  );
  expect(html).toMatch(/aria-pressed="true"[^>]*>20 phút/);
  expect(html).toContain('aria-checked="true"');
  expect(html).toContain("08:30");
  expect(html).toContain("Asia/Bangkok");
  expect(html).toContain("Bật thông báo đẩy");
  expect(html).toContain("đã đăng ký: 2");
});
