import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), one: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));
import { POST } from "./route";
const base = { slug: "a", version: 1 };
const complete = { ...base, action: "complete", pass: 1, captionsUsed: true, answer: 0, rating: 50 };
const q = { kind: "main-idea", question: "Why?", options: ["a", "b", "c", "d"], answer: 0 };
function request(body: unknown = complete, origin: string | null = "http://localhost:8050") { return new Request("http://localhost:8050/api/listen-pass", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: origin ? { origin } : {} }); }
function setup(passes = 0, tests: unknown = { mcq: [q] }, version: number | null = 1) {
  mock.one.mockReset().mockResolvedValueOnce({ id: "lesson", published: 2 }).mockResolvedValueOnce({ payload: { tests } }).mockResolvedValueOnce({ step: "listen", listen_passes: passes, content_version: version });
}
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue({ id: "user" });
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  setup();
});
it("checks origin before authentication", async () => { expect((await POST(request(complete, null))).status).toBe(403); expect(mock.getCurrentUser).not.toHaveBeenCalled(); });
it("requires session and limits body", async () => {
  mock.getCurrentUser.mockResolvedValueOnce(null); expect((await POST(request())).status).toBe(401);
  expect((await POST(request("đ".repeat(513)))).status).toBe(413);
});
it("rejects malformed bodies, slug and unavailable content", async () => {
  expect((await POST(request("{"))).status).toBe(400);
  expect((await POST(request({ ...complete, slug: "../bad" }))).status).toBe(404);
  expect((await POST(request({ ...complete, rating: 30 }))).status).toBe(400);
  mock.one.mockReset().mockResolvedValue(null); expect((await POST(request())).status).toBe(404);
  setup(); expect((await POST(request({ ...complete, version: 3 }))).status).toBe(400);
  mock.one.mockReset().mockResolvedValueOnce({ id: "lesson", published: 2 }).mockResolvedValueOnce(null);
  expect((await POST(request())).status).toBe(400);
});
it("rejects skipped or repeated passes without a listen_pass insert", async () => {
  for (const body of [complete, { ...complete, pass: 3, answer: null }]) {
    setup(1); mock.query.mockClear();
    expect((await POST(request(body))).status).toBe(409);
    expect(mock.query.mock.calls.some(([sql]) => sql.startsWith("insert into public.listen_pass "))).toBe(false);
  }
});
it("requires an answer exactly when main idea exists", async () => {
  expect((await POST(request({ ...complete, answer: null }))).status).toBe(400);
  setup(0, null);
  expect((await POST(request({ ...complete, answer: null }))).status).toBe(204);
});
it("grades on server and inserts once across duplicate requests", async () => {
  expect((await POST(request())).status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("insert into public.listen_pass "), ["user", "lesson", 1, 1, true, 0, true, 50]);
  setup(1); expect((await POST(request())).status).toBe(409);
  expect(mock.query.mock.calls.filter(([sql]) => sql.startsWith("insert into public.listen_pass "))).toHaveLength(1);
});
it("grades checks without writing", async () => {
  for (const answer of [0, 1]) {
    setup(); const r = await POST(request({ ...base, action: "check-main-idea", answer }));
    expect(r.status).toBe(200); expect(r.headers.get("cache-control")).toBe("no-store"); expect(await r.json()).toEqual({ correct: answer === 0 });
  }
  expect(mock.query).not.toHaveBeenCalled();
  setup(0, null); expect((await POST(request({ ...base, action: "check-main-idea", answer: 0 }))).status).toBe(404);
});
it("grades checks against the pinned content version", async () => {
  setup(0, { mcq: [q] }, 2); mock.one.mockResolvedValueOnce({ payload: { tests: { mcq: [{ ...q, answer: 1 }] } } });
  const r = await POST(request({ ...base, action: "check-main-idea", answer: 1 }));
  expect(r.status).toBe(200); expect(await r.json()).toEqual({ correct: true });
  expect(mock.one).toHaveBeenLastCalledWith(expect.stringContaining("from public.lesson_content"), ["lesson", 2]);
});
it("rejects completing when the listening step is over", async () => {
  mock.one.mockReset().mockResolvedValueOnce({ id: "lesson", published: 2 }).mockResolvedValueOnce({ payload: { tests: { mcq: [q] } } }).mockResolvedValueOnce({ step: "test", listen_passes: 1, content_version: 1 });
  expect((await POST(request({ ...complete, pass: 2, answer: null, rating: null, captionsUsed: false }))).status).toBe(409);
  expect(mock.query).not.toHaveBeenCalledWith(expect.stringContaining("insert into public.listen_pass"), expect.anything());
});
it("allows skipping only after pass one", async () => {
  expect((await POST(request({ ...base, action: "skip-to-test" }))).status).toBe(409);
  setup(1); expect((await POST(request({ ...base, action: "skip-to-test" }))).status).toBe(204);
});
it("pins grading to progress version and never records pass two captions", async () => {
  setup(0, {mcq: [q]}, 2); mock.one.mockResolvedValueOnce({payload:{tests:{mcq:[{...q,answer:1}]}}});
  expect((await POST(request())).status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("insert into public.listen_pass "), ["user", "lesson", 2, 1, true, 0, false, 50]);
  setup(1); expect((await POST(request({...complete,pass:2,answer:null,rating:null}))).status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(expect.stringContaining("insert into public.listen_pass "), ["user", "lesson", 1, 2, false, null, null, null]);
});
it("hides database errors", async () => { mock.withUser.mockRejectedValue(new Error("secret")); const r = await POST(request()); expect(r.status).toBe(500); expect(await r.text()).toBe(""); });

it("cộng phút học vào daily_activity khi hoàn thành lượt nghe", async () => {
  mock.one
    .mockReset()
    .mockResolvedValueOnce({ id: "lesson", published: 2, duration_ms: 180_000 })
    .mockResolvedValueOnce({ payload: { tests: { mcq: [q] } } })
    .mockResolvedValueOnce({ step: "listen", listen_passes: 0, content_version: 1 })
    .mockResolvedValueOnce({ timezone: "Asia/Ho_Chi_Minh" });
  const r = await POST(request());
  expect(r.status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(
    expect.stringContaining("insert into public.daily_activity"),
    ["user", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 3],
  );
});
