import { beforeEach, expect, it, vi } from "vitest";
import {
  getAdminBetaMetrics,
  getAdminLearnerDetail,
  listAdminAccountDeletionLogs,
  listAdminLearners,
} from "./learners";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  system: vi.fn(),
  withUser: vi.fn(),
  query: vi.fn(),
  fetchProgressSummaryWithDb: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/auth/session", () => mocks);
vi.mock("../../lib/db", () => mocks);
vi.mock("../progress/data", () => mocks);

const id = "00000000-0000-4000-8000-000000000051";
const options = { now: new Date("2026-01-07T17:00Z") };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireAdmin.mockResolvedValue({ id });
  mocks.system.mockImplementation((fn) => fn({ query: mocks.query }));
  mocks.withUser.mockImplementation((_, fn) => fn({ query: mocks.query }));
});

it("gates all reads before database access", async () => {
  mocks.requireAdmin.mockRejectedValue(new Error("redirect"));
  for (const read of [
    getAdminBetaMetrics,
    listAdminLearners,
    listAdminAccountDeletionLogs,
    () => getAdminLearnerDetail(id),
  ]) {
    await expect(read()).rejects.toThrow("redirect");
  }
  expect(mocks.system).not.toHaveBeenCalled();
  expect(mocks.withUser).not.toHaveBeenCalled();
});

it("rejects invalid and missing accounts", async () => {
  expect(await getAdminLearnerDetail("bad")).toEqual({ kind: "not-found" });
  expect(mocks.system).not.toHaveBeenCalled();
  mocks.query.mockResolvedValue([]);
  expect(await getAdminLearnerDetail(id)).toEqual({ kind: "not-found" });
  expect(mocks.fetchProgressSummaryWithDb).not.toHaveBeenCalled();
});

it("returns only account and aggregate fields", async () => {
  const privateData = { text: "private", audio_path: "private", answers: "private" };
  mocks.query.mockResolvedValue([{ id, lastActiveDate: "2026-01-05", ...privateData }]);
  mocks.fetchProgressSummaryWithDb.mockResolvedValue({
    overview: {
      minutesThisWeek: 20,
      dailyGoalMinutes: 15,
      weeklyGoalMinutes: 75,
      lessonsDoneThisWeek: 1,
      lessonsDoneTotal: 2,
      sentencesShadowedThisWeek: 5,
      streakDays: 2,
      ...privateData,
    },
    weeks: [
      {
        weekStart: "2026-01-05",
        label: "05/01",
        minutes: 20,
        listeningAvg: 80,
        pronunciationAvg: 75,
        errorGroupRates: {},
        ...privateData,
      },
    ],
    weakPhonemes: [],
    topListeningErrors: [],
    hasAnyActivity: true,
    ...privateData,
  });
  const result = await getAdminLearnerDetail(id, options);
  expect(result).toMatchObject({
    kind: "ok",
    data: { isSelf: true, learner: { inactive3d: true }, summary: { weeks: [{ label: "05/01", minutes: 20 }] } },
  });
  expect(JSON.stringify(result)).not.toMatch(/text|audio_path|answers/);
});

it("computes beta metrics in Vietnam time", async () => {
  mocks.query
    .mockResolvedValueOnce([{ id, signupDate: "2026-01-01" }])
    .mockResolvedValueOnce([{ userId: id, date: "2026-01-08", minutes: 12, hasActivity: true }]);
  expect(await getAdminBetaMetrics(options)).toMatchObject({
    kind: "ok",
    data: { day7RetentionPercent: 100, avgMinutes7d: 12 },
  });
});

it("reads logs as the admin and handles query failures", async () => {
  mocks.query.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error());
  expect(await listAdminAccountDeletionLogs()).toEqual({ kind: "ok", data: [] });
  expect(mocks.withUser).toHaveBeenCalledWith({ id }, expect.any(Function));
  expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining("limit"), [20]);
  expect(await listAdminLearners()).toEqual({ kind: "error" });
});
