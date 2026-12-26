import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DELETE } from "./route";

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

function send(value = id, from = origin) {
  return DELETE(new Request(origin + "/api/vocab/" + value, { method: "DELETE", headers: { origin: from } }),
    { params: Promise.resolve({ id: value }) });
}
it("rejects malformed UUIDs", async () => {
  expect((await send("bad")).status).toBe(400);
  expect(one).not.toHaveBeenCalled();
});
it("deletes only the owner's card", async () => {
  one.mockResolvedValueOnce({ id });
  const response = await send();
  expect(response.status).toBe(204);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(one).toHaveBeenCalledWith(expect.stringContaining("delete from public.vocab_item"), [id, "user"]);
});
