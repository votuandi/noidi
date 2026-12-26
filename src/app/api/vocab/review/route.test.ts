import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const { one, session } = vi.hoisted(() => ({ one: vi.fn(), session: vi.fn() }));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: session }));
vi.mock("../../../../lib/db", () => ({ withUser: (_: unknown, run: (db: { one: typeof one }) => unknown) => run({ one }) }));
const id = "12121212-1234-4123-8111-111111111111";
const origin = "https://example.test";
beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  session.mockResolvedValue({ id: "user" });
  one.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); });

it("rejects cross-origin and anonymous requests", async () => {
  expect((await send(undefined, "https://other.test")).status).toBe(403);
  session.mockResolvedValueOnce(null);
  expect((await send()).status).toBe(401);
  expect(one).not.toHaveBeenCalled();
});
it("hides other users' cards", async () => {
  one.mockResolvedValueOnce(null);
  expect((await send()).status).toBe(404);
  expect(one).toHaveBeenCalledWith(expect.stringContaining("id = $1 and user_id = $2"), [id, "user"]);
  expect(one).toHaveBeenCalledTimes(1);
});
it("handles database errors", async () => {
  one.mockRejectedValueOnce(Error());
  expect((await send()).status).toBe(500);
});

function send(body = JSON.stringify({ id, rating: "good" }), from = origin) {
  return POST(new Request(origin + "/api/vocab/review", { method: "POST", headers: { origin: from }, body }));
}
it.each(["{", "null", ...[
  { id: "bad" }, { rating: "other" }, { ease: 3 }, { intervalDays: 90 }, { dueAt: "later" },
].map(extra => JSON.stringify({ id, rating: "good", ...extra }))])("rejects %s", async body => {
  expect((await send(body)).status).toBe(400);
  expect(one).not.toHaveBeenCalled();
});
it("limits bytes", async () => {
  expect((await send("á".repeat(257))).status).toBe(413);
});
it("computes the schedule server-side and returns the stored result", async () => {
  const due = new Date();
  one.mockResolvedValueOnce({ id, ease: "2.50", interval_days: 1 })
    .mockResolvedValueOnce({ id, ease: "2.50", interval_days: 6, due_at: due });
  const response = await send();
  expect(one).toHaveBeenLastCalledWith(expect.stringContaining("id = $4 and user_id = $5"), [2.5, 6, expect.any(Date), id, "user"]);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ id, ease: 2.5, intervalDays: 6, dueAt: due.toISOString() });
});
