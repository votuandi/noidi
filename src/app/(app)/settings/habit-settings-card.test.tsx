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

it.each([0, 2])(
  "A → B có %i thiết bị khác, chỉ bật bằng endpoint mới",
  async (count) => {
    const { deviceStatus, enableDevice } =
      await import("./habit-settings-card");
    const old = {
      endpoint: "https://example.com/A",
      unsubscribe: vi.fn().mockResolvedValue(true),
    };
    const fresh = { endpoint: "https://example.com/B" };
    const subscribe = vi.fn().mockResolvedValue(fresh);
    const manager = {
      getSubscription: async () => old,
      subscribe,
    } as unknown as PushManager;
    const request = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({
          subscriptionCount: count,
          currentDeviceSubscribed: false,
          publicKey: "key",
        }),
      );
    vi.stubGlobal("fetch", request);
    try {
      expect((await deviceStatus(manager)).owned).toBeNull();
      expect(request.mock.calls[0][0]).toContain(
        encodeURIComponent(old.endpoint),
      );
      expect(old.unsubscribe).not.toHaveBeenCalled();
      expect(await enableDevice(manager)).toBe(fresh);
      expect(old.unsubscribe).toHaveBeenCalledBefore(subscribe);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
