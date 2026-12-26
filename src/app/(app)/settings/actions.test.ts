import { it, vi, expect } from "vitest";
import { updateHabitSettingsAction } from "./actions";
const mock = vi.hoisted(() => ({ query: vi.fn(), refresh: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mock.refresh }));
vi.mock("@/content/shadowing", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "u" }),
}));
vi.mock("@/lib/db", () => ({
  withUser: (_: unknown, fn: CallableFunction) => fn(mock),
}));
vi.mock("@/content/habits", () => import("../../../content/habits"));
vi.mock(
  "@/features/habits/config",
  () => import("../../../features/habits/config"),
);
it("lọc đầu vào và lưu cài đặt cho phiên hiện tại", async () => {
  const input = {
    dailyMinutes: 15,
    timezone: "UTC",
    reminderTime: "20:00:00",
    reminderEnabled: true,
  };
  for (const patch of [
    { dailyMinutes: 12 },
    { timezone: "Fake" },
    { reminderTime: "25:01" },
  ])
    expect((await updateHabitSettingsAction({ ...input, ...patch })).ok).toBe(
      false,
    );
  expect(mock.query).not.toHaveBeenCalled();
  expect((await updateHabitSettingsAction(input)).ok).toBe(true);
  expect(mock.query.mock.calls[0][1]).toEqual(["u", 15, "UTC", true, "20:00"]);
  expect(mock.refresh.mock.calls).toEqual([["/settings"], ["/progress"]]);
  expect(
    (
      await updateHabitSettingsAction({
        ...input,
        reminderEnabled: false,
        reminderTime: "",
      })
    ).ok,
  ).toBe(true);
});
