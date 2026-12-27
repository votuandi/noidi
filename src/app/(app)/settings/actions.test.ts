import { beforeEach, it, vi, expect } from "vitest";
import { updateHabitSettingsAction, updateLearningProfileAction } from "./actions";
import { DEFAULT_LEVEL } from "../../../features/placement/config";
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
vi.mock("@/content/placement", () => import("../../../content/placement"));
vi.mock(
  "@/features/habits/config",
  () => import("../../../features/habits/config"),
);
vi.mock(
  "@/features/placement/config",
  () => import("../../../features/placement/config"),
);

beforeEach(() => {
  vi.clearAllMocks();
});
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
  expect(mock.refresh.mock.calls).toEqual([["/settings"], ["/progress"], ["/today"]]);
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

it("mặc định trình độ là B1 và kiểm tra đầu vào khi cập nhật trình độ & mục tiêu", async () => {
  expect(DEFAULT_LEVEL).toBe("B1");

  expect(
    (
      await updateLearningProfileAction({
        listenLevel: "C1",
        speakLevel: "B1",
        goal: "meetings_work",
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await updateLearningProfileAction({
        listenLevel: "B1",
        speakLevel: "A1",
        goal: "meetings_work",
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await updateLearningProfileAction({
        listenLevel: "B1",
        speakLevel: "B1",
        goal: "invalid_goal",
      })
    ).ok,
  ).toBe(false);
  expect(mock.query).not.toHaveBeenCalled();

  const saved = await updateLearningProfileAction({
    listenLevel: "B2",
    speakLevel: "B1",
    goal: "presentations",
  });
  expect(saved.ok).toBe(true);
  expect(mock.query.mock.calls[0][1]).toEqual(["u", "B2", "B1", "presentations"]);
  expect(mock.refresh.mock.calls).toEqual([["/settings"], ["/library"], ["/today"]]);

  const clearedGoal = await updateLearningProfileAction({
    listenLevel: "A2",
    speakLevel: "A2",
    goal: null,
  });
  expect(clearedGoal.ok).toBe(true);
  expect(mock.query.mock.calls[1][1]).toEqual(["u", "A2", "A2", null]);
});
