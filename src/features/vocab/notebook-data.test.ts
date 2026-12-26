import { expect, it, vi } from "vitest";
import type { DbUser } from "../../lib/db";
import { getDueVocabCount, getVocabNotebook } from "./notebook-data";

const db = vi.hoisted(() => ({ query: vi.fn(), one: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../lib/db", () => ({ withUser: (_: unknown, run: (client: typeof db) => unknown) => run(db) }));
vi.mock("../../lib/db/pool", () => ({ system: async () => null }));
vi.mock("../../lib/storage/objects", () => ({ lessonMediaUrl: (path: string) => {
  if (path === "bad") throw Error();
  return "/" + path;
} }));

const user = { id: "u" } as DbUser;
const now = new Date(0);
it("hydrates legacy cards from published content and prefers saved snapshots", async () => {
  const row = {
    id: "v", term: "RUN", segment_id: "s", lesson_id: "l", slug: "lesson", title: "Bài",
    ease: "2.50", interval_days: 0, due_at: now, created_at: now, audio: "clip",
    payload: {
      vocab: [{ term: "run", segmentId: "s", ipa: "/rʌn/", vi: "chạy", startMs: 5, endMs: 10 }],
      segments: [{ id: "s", speaker: "A", startMs: 0, endMs: 20, text: "We run.", words: [{ t: "run", s: 5, e: 10 }] }],
    },
  };
  db.query.mockResolvedValue([row, ...["approved", "auto_dict", "auto_ai"].map(meaning_source => ({
    ...row, meaning_source, meaning_vi: "vận hành", audio: "bad", due_at: new Date(1),
  }))]);
  db.one.mockResolvedValue({ level: "B1" });
  const result = await getVocabNotebook(user, now);
  expect(db.query).toHaveBeenCalledWith(expect.stringContaining("l.status = 'published'"), ["u"]);
  if (result.kind !== "ok") throw Error();
  expect(result.data).toMatchObject({ learnerLevel: "B1", dueCount: 1, lessons: [{ id: "l" }] });
  expect(result.data.items[0]).toMatchObject({
    ease: 2.5, contextText: "We run.", startMs: 0, endMs: 20, meaningVi: "chạy", ipa: "/rʌn/", audioUrl: "/clip",
  });
  expect(result.data.items[0]).not.toHaveProperty("payload");
  expect(result.data.items.slice(1).map(i => i.meaningSource)).toEqual(["approved", "auto_dict", "auto_ai"]);
  expect(result.data.items[1]).toMatchObject({ audioUrl: null, meaningVi: "vận hành" });
});
it("counts due cards for this user", async () => {
  db.one.mockResolvedValue({ count: 3 });
  expect(await getDueVocabCount(user, now)).toBe(3);
  expect(db.one).toHaveBeenCalledWith(expect.stringContaining("user_id = $1 and due_at <= $2"), ["u", now]);
});
