import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), one: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));
import { POST } from "./route";
const user = { id: "user-id" };
const request = (body = JSON.stringify({ slug: "standup-delay-b1", positionMs: 10, version: 1, pass: 1 }), origin: string | null = "http://localhost:8050") => new Request("http://localhost:8050/api/progress", { method: "POST", body, headers: origin ? { origin } : {} });
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  mock.one.mockResolvedValue({ id: "lesson-id", duration_ms: 100, published: 1 });
});
it("checks Origin before session", async () => {
  for (const origin of [null, "https://evil.test"]) expect((await POST(request(undefined, origin))).status).toBe(403);
  expect(mock.getCurrentUser).not.toHaveBeenCalled();
});
it("rejects unconfigured production origin", async () => { vi.stubEnv("APP_URL", ""); vi.stubEnv("NODE_ENV", "production"); expect((await POST(request())).status).toBe(403); vi.unstubAllEnvs(); });
it("requires a session", async () => { mock.getCurrentUser.mockResolvedValue(null); expect((await POST(request())).status).toBe(401); });
it("limits UTF-8 bytes", async () => { expect((await POST(request("a".repeat(1025)))).status).toBe(413); expect((await POST(request("đ".repeat(513)))).status).toBe(413); });
it("rejects invalid bodies", async () => {
  for (const body of ["{", JSON.stringify({ slug: "a", positionMs: 10, extra: true }), ...[-1, 1.5, "10"].map(positionMs => JSON.stringify({ slug: "a", positionMs }))]) expect((await POST(request(body))).status).toBe(400);
});
it("returns 404 for invalid slug or unavailable lesson", async () => { expect((await POST(request(JSON.stringify({ slug: "../bad", positionMs: 0 })))).status).toBe(404); mock.one.mockResolvedValue(null); expect((await POST(request())).status).toBe(404); });
it("rejects position past duration", async () => { expect((await POST(request(JSON.stringify({ slug: "a", positionMs: 101, version: 1, pass: 1 })))).status).toBe(400); expect(mock.query).not.toHaveBeenCalled(); });
it("upserts only position for existing progress", async () => {
  const response = await POST(request()); expect(response.status).toBe(204); expect(response.headers.get("cache-control")).toBe("no-store");
  expect(mock.withUser).toHaveBeenCalledWith(user, expect.any(Function));
  expect(mock.query).toHaveBeenCalledWith("insert into public.lesson_progress (user_id, lesson_id, step, position_ms, content_version) values ($1, $2, 'listen', $3, $4) on conflict (user_id, lesson_id) do update set position_ms = excluded.position_ms, content_version = coalesce(public.lesson_progress.content_version, excluded.content_version) where public.lesson_progress.step = 'listen' and public.lesson_progress.listen_passes = 0", [user.id, "lesson-id", 10, 1]);
});
it("hides database errors", async () => { mock.withUser.mockRejectedValue(new Error("secret")); const response = await POST(request()); expect(response.status).toBe(500); expect(await response.text()).toBe(""); });

it("rejects unknown content version before writing progress", async () => {
 mock.one.mockResolvedValueOnce({id:"lesson-id",duration_ms:100}).mockResolvedValueOnce(null);
 expect((await POST(request())).status).toBe(400);
 expect(mock.query).not.toHaveBeenCalled();
});

it("rejects a content version newer than the published one", async () => {
  mock.one.mockResolvedValueOnce({ id: "lesson-id", duration_ms: 100, published: 1 }).mockResolvedValueOnce({ "?column?": 1 });
  expect((await POST(request(JSON.stringify({ slug: "a", positionMs: 10, version: 2, pass: 1 })))).status).toBe(400);
  expect(mock.query).not.toHaveBeenCalled();
});

it("requires pass and updates later passes only while current", async () => {
 expect((await POST(request(JSON.stringify({slug:"a",version:1,positionMs:0})))).status).toBe(400);
 expect((await POST(request(JSON.stringify({slug:"a",version:1,positionMs:10,pass:2})))).status).toBe(204);
 expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("listen_passes = $5 - 1"), [user.id,"lesson-id",10,1,2]);
});
