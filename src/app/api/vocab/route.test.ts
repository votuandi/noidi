import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), one: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));
import { POST } from "./route";
const user = { id: "user-id" };
const body = { slug: "standup-delay-b1", version: 2, term: "finished", saved: true };
const request = (text = JSON.stringify(body), origin: string | null = "http://localhost:8050") => new Request("http://localhost:8050/api/vocab", { method: "POST", body: text, headers: origin ? { origin } : {} });
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  mock.one.mockResolvedValueOnce({ id: "lesson-id" }).mockResolvedValueOnce({ payload: { vocab: [{ term: "finished", ipa: "f", vi: "xong", segmentId: "s1", startMs: 865, endMs: 1300 }] } });
});
it("checks Origin before session", async () => {
  for (const origin of [null, "https://evil.test"]) expect((await POST(request(undefined, origin))).status).toBe(403);
  expect(mock.getCurrentUser).not.toHaveBeenCalled();
});
it("requires login", async () => { mock.getCurrentUser.mockResolvedValue(null); expect((await POST(request())).status).toBe(401); });
it("limits actual UTF-8 bytes", async () => {
  for (const text of ["a".repeat(1025), "đ".repeat(513)]) expect((await POST(request(text))).status).toBe(413);
  expect(mock.withUser).not.toHaveBeenCalled();
});
it("rejects malformed bodies", async () => { expect((await POST(request("{"))).status).toBe(400); });
it("rejects malformed slug without a DB write", async () => {
  expect((await POST(request(JSON.stringify({ ...body, slug: "../bad" })))).status).toBe(404); expect(mock.query).not.toHaveBeenCalled();
});
it.each(["lesson", "content", "term", "case"])("rejects unavailable %s without writing", async kind => {
  mock.one.mockReset();
  if (kind === "lesson") mock.one.mockResolvedValue(null);
  else mock.one.mockResolvedValueOnce({ id: "lesson-id" }).mockResolvedValueOnce(kind === "content" ? null : { payload: { vocab: kind === "term" ? [] : [{ term: "Finished", ipa: "f", vi: "x", segmentId: "s1", startMs: 0, endMs: 1 }] } });
  expect((await POST(request())).status).toBe(404); expect(mock.query).not.toHaveBeenCalled();
});
it("inserts exact user, term and segment from the requested content version", async () => {
  const response = await POST(request()); expect(response.status).toBe(204); expect(response.headers.get("cache-control")).toBe("no-store"); expect(await response.text()).toBe("");
  expect(mock.withUser).toHaveBeenCalledWith(user, expect.any(Function));
  expect(mock.one).toHaveBeenNthCalledWith(1, "select id, coalesce(published_version, version) as published from public.lesson where slug = $1 and status = 'published'", [body.slug]);
  expect(mock.one).toHaveBeenNthCalledWith(2, "select payload from public.lesson_content where lesson_id = $1 and version = $2", ["lesson-id", 2]);
  expect(mock.query).toHaveBeenCalledWith("insert into public.vocab_item (user_id, term, lesson_id, segment_id) values ($1, $2, $3, $4) on conflict (user_id, lesson_id, term) do nothing", [user.id, "finished", "lesson-id", "s1"]);
});
it("rejects a content version newer than the published one", async () => {
  mock.one.mockReset(); mock.one.mockResolvedValueOnce({ id: "lesson-id", published: 1 });
  expect((await POST(request())).status).toBe(404); expect(mock.one).toHaveBeenCalledTimes(1); expect(mock.query).not.toHaveBeenCalled();
});
it("deletes only the current user's saved term", async () => {
  const response = await POST(request(JSON.stringify({ ...body, saved: false })));
  expect(response.status).toBe(204); expect(response.headers.get("cache-control")).toBe("no-store"); expect(await response.text()).toBe("");
  expect(mock.query).toHaveBeenCalledWith("delete from public.vocab_item where user_id = $1 and lesson_id = $2 and term = $3", [user.id, "lesson-id", "finished"]);
});
it("hides DB errors", async () => { mock.withUser.mockRejectedValue(new Error("secret")); const response = await POST(request()); expect(response.status).toBe(500); expect(await response.text()).toBe(""); });
it("checks the term against the pinned version, not the latest one", async () => {
  // Người học ghim v1; bài đã lên v2 với từ mới "deadline" chỉ có ở v2.
  const v1 = { payload: { vocab: [{ term: "finished", ipa: "f", vi: "xong", segmentId: "s1", startMs: 865, endMs: 1300 }] } };
  mock.one.mockReset();
  mock.one.mockResolvedValueOnce({ id: "lesson-id" }).mockResolvedValueOnce(v1);
  expect((await POST(request(JSON.stringify({ ...body, version: 1, term: "deadline" })))).status).toBe(404);
  expect(mock.one).toHaveBeenNthCalledWith(2, "select payload from public.lesson_content where lesson_id = $1 and version = $2", ["lesson-id", 1]);
  expect(mock.query).not.toHaveBeenCalled();
  mock.one.mockResolvedValueOnce({ id: "lesson-id" }).mockResolvedValueOnce(v1);
  expect((await POST(request(JSON.stringify({ ...body, version: 1 })))).status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("insert into public.vocab_item"), [user.id, "finished", "lesson-id", "s1"]);
});
