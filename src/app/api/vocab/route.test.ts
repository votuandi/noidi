import { beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ getCurrentUser: vi.fn(), withUser: vi.fn(), one: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mock.getCurrentUser }));
vi.mock("@/lib/db", () => ({ withUser: mock.withUser }));

import { POST } from "./route";

const user = { id: "user-id" };
const body = { slug: "standup-delay-b1", version: 2, term: "finished", saved: true };
const selectionBody = {
  slug: "standup-delay-b1",
  version: 2,
  segmentId: "s1",
  fromWord: 1,
  toWord: 1,
  saved: true,
};
const SAMPLE_PAYLOAD = {
  id: "standup-delay-b1",
  segments: [
    {
      id: "s1",
      speaker: "A",
      startMs: 100,
      endMs: 2500,
      text: "Finished staging early.",
      words: [
        { t: "Finished", s: 100, e: 600 },
        { t: "staging", s: 865, e: 1300 },
        { t: "early.", s: 1320, e: 2100 },
      ],
    },
  ],
  vocab: [{ term: "finished", ipa: "f", vi: "xong", segmentId: "s1", startMs: 100, endMs: 600 }],
};

const request = (text = JSON.stringify(body), origin: string | null = "http://localhost:8050") =>
  new Request("http://localhost:8050/api/vocab", {
    method: "POST",
    body: text,
    headers: origin ? { origin } : {},
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "http://localhost:8050");
  mock.getCurrentUser.mockResolvedValue(user);
  mock.withUser.mockImplementation(async (_user, fn) => fn({ one: mock.one, query: mock.query }));
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });
});

it("checks Origin before session", async () => {
  for (const origin of [null, "https://evil.test"]) expect((await POST(request(undefined, origin))).status).toBe(403);
  expect(mock.getCurrentUser).not.toHaveBeenCalled();
});

it("requires login", async () => {
  mock.getCurrentUser.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);
});

it("limits actual UTF-8 bytes", async () => {
  for (const text of ["a".repeat(1025), "đ".repeat(513)]) expect((await POST(request(text))).status).toBe(413);
  expect(mock.withUser).not.toHaveBeenCalled();
});

it("rejects malformed bodies", async () => {
  expect((await POST(request("{"))).status).toBe(400);
});

it("rejects malformed slug without a DB write", async () => {
  expect((await POST(request(JSON.stringify({ ...body, slug: "../bad" })))).status).toBe(404);
  expect(mock.query).not.toHaveBeenCalled();
});

it.each(["lesson", "content", "term", "case"])("rejects unavailable %s without writing", async (kind) => {
  mock.one.mockReset();
  if (kind === "lesson") mock.one.mockResolvedValue(null);
  else {
    mock.one
      .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
      .mockResolvedValueOnce(
        kind === "content"
          ? null
          : {
              payload: {
                vocab:
                  kind === "term"
                    ? []
                    : [{ term: "Finished", ipa: "f", vi: "x", segmentId: "s1", startMs: 0, endMs: 1 }],
              },
            },
      );
  }
  expect((await POST(request())).status).toBe(404);
  expect(mock.query).not.toHaveBeenCalled();
});

it("upserts sentence audio range snapshot for card variant and deduplicates case variants", async () => {
  const response = await POST(request());
  expect(response.status).toBe(204);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("");
  expect(mock.query).toHaveBeenNthCalledWith(
    1,
    "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3) and term <> $3",
    [user.id, "lesson-id", "finished"],
  );
  expect(mock.query).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining("on conflict (user_id, lesson_id, term) do update"),
    [user.id, "finished", "lesson-id", "s1", 2, "Finished staging early.", 100, 2500, "f", "xong", "approved"],
  );
});

it("rejects a content version newer than the published one", async () => {
  mock.one.mockReset();
  mock.one.mockResolvedValueOnce({ id: "lesson-id", published: 1 });
  expect((await POST(request())).status).toBe(404);
  expect(mock.one).toHaveBeenCalledTimes(1);
  expect(mock.query).not.toHaveBeenCalled();
});

it("deletes only the current user's saved term (case-insensitive for card variant)", async () => {
  const response = await POST(request(JSON.stringify({ ...body, saved: false })));
  expect(response.status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(
    "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3)",
    [user.id, "lesson-id", "finished"],
  );
});

it("hides DB errors", async () => {
  mock.withUser.mockRejectedValue(new Error("secret"));
  const response = await POST(request());
  expect(response.status).toBe(500);
  expect(await response.text()).toBe("");
});

it("saves transcript selection with sentence audio range from cache (cannot spoof text/timestamps/meaning)", async () => {
  mock.one.mockReset();
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
    .mockResolvedValueOnce({
      ipa: "/ˈsteɪdʒɪŋ/",
      meaning_vi: "Môi trường thử",
      meaning_source: "auto_dict",
    });

  const response = await POST(request(JSON.stringify({ ...selectionBody, fromWord: 1, toWord: 1 })));
  expect(response.status).toBe(204);
  expect(mock.query).toHaveBeenNthCalledWith(
    1,
    "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3) and term <> $3",
    [user.id, "lesson-id", "staging"],
  );
  expect(mock.query).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining("on conflict (user_id, lesson_id, term) do update"),
    [
      user.id,
      "staging",
      "lesson-id",
      "s1",
      2,
      "Finished staging early.",
      100,
      2500,
      "/ˈsteɪdʒɪŋ/",
      "Môi trường thử",
      "auto_dict",
    ],
  );
});

it("normalizes transcript selection term to approved card.term (Finished -> finished) and deduplicates case variants", async () => {
  mock.one.mockReset();
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });

  // Từ đầu câu là "Finished" nhưng vocab duyệt là "finished"
  const response = await POST(request(JSON.stringify({ ...selectionBody, fromWord: 0, toWord: 0 })));
  expect(response.status).toBe(204);
  expect(mock.query).toHaveBeenNthCalledWith(
    1,
    "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = lower($3) and term <> $3",
    [user.id, "lesson-id", "finished"],
  );
  expect(mock.query).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining("on conflict (user_id, lesson_id, term) do update"),
    [user.id, "finished", "lesson-id", "s1", 2, "Finished staging early.", 100, 2500, "f", "xong", "approved"],
  );
});

it("rejects saving transcript selection when neither approved nor cached (404)", async () => {
  mock.one.mockReset();
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD })
    .mockResolvedValueOnce(null);

  const response = await POST(request(JSON.stringify({ ...selectionBody, fromWord: 1, toWord: 1 })));
  expect(response.status).toBe(404);
  expect(mock.query).not.toHaveBeenCalled();
});

it("deletes transcript selection when saved=false", async () => {
  mock.one.mockReset();
  mock.one
    .mockResolvedValueOnce({ id: "lesson-id", published: 2 })
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ payload: SAMPLE_PAYLOAD });

  const response = await POST(request(JSON.stringify({ ...selectionBody, fromWord: 0, toWord: 0, saved: false })));
  expect(response.status).toBe(204);
  expect(mock.query).toHaveBeenCalledWith(
    "delete from public.vocab_item where user_id = $1 and lesson_id = $2 and lower(term) = $3",
    [user.id, "lesson-id", "finished"],
  );
});
