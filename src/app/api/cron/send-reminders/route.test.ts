import { it, expect, vi } from "vitest";
import { GET } from "./route";
vi.mock("../../../../features/habits/dispatch", () => ({
  runScheduledReminders: async () => ({ scanned: 0 }),
}));
it("bảo vệ cron", async () => {
  const req = new Request("https://example.com", {
    headers: { authorization: "Bearer abcdefghijklmnop" },
  });
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(req)).status).toBe(503);
  vi.stubEnv("CRON_SECRET", "abcdefghijklmnox");
  expect((await GET(req)).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "abcdefghijklmnop");
  expect((await GET(req)).status).toBe(200);
  vi.unstubAllEnvs();
});
