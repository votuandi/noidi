import { mkdtemp, mkdir, readFile, rm, symlink, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { isValidSlug, listLessons, readLesson, resolveContentRoot } from "./content-dir";

let root: string;
const brief = { topic: "work", title: "Daily sync", situation: "At work", cefr: "B1", speakers: [
  { id: "A", name: "Linh", accent: "en-US", role: "Developer" },
  { id: "B", name: "Sam", accent: "en-US", role: "Lead" },
], focus: ["final-s"] };
beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), "noidi-content-")); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
async function lesson(slug: string) {
  const dir = path.join(root, slug);
  await mkdir(dir);
  await writeFile(path.join(dir, "brief.yaml"), JSON.stringify(brief));
  return dir;
}
it("lists valid lessons, deduplicates accents and sorts by the latest direct file", async () => {
  const first = await lesson("first");
  const second = await lesson("second");
  await lesson("Bad_Name");
  await mkdir(path.join(root, "empty"));
  await writeFile(path.join(second, "script.json"), await readFile("pipeline/tests/fixtures/approval/approved-script.json"));
  await utimes(path.join(first, "brief.yaml"), new Date("2030-01-01"), new Date("2030-01-01"));
  const result = await listLessons(root);
  expect(result.kind).toBe("ok");
  if (result.kind !== "ok") return;
  expect(result.data.map((item) => item.slug)).toEqual(["first", "second"]);
  expect(result.data[0]).toMatchObject({ title: "Daily sync", accents: ["en-US"], script: "missing" });
  expect(result.data[1].script).toBe("approved");
  const detail = await readLesson(root, "second");
  expect(detail.kind === "ok" && detail.data.scriptData?.lines[0].speaker).toBe("A");
});
it("contains parse and missing-field failures within each lesson", async () => {
  const broken = await lesson("broken");
  await lesson("healthy");
  await writeFile(path.join(broken, "brief.yaml"), "title: [broken");
  await writeFile(path.join(broken, "script.json"), "{");
  const result = await listLessons(root);
  expect(result.kind === "ok" && result.data.find((item) => item.slug === "broken")).toMatchObject({ briefValid: false, script: "invalid" });
  expect(result.kind === "ok" && result.data.length).toBe(2);
  await writeFile(path.join(broken, "script.json"), "{}");
  expect(await readLesson(root, "broken")).toMatchObject({ kind: "ok", data: { script: "invalid" } });
});
it("handles empty and unavailable roots", async () => {
  expect(await listLessons(root)).toEqual({ kind: "ok", data: [] });
  expect(await listLessons(path.join(root, "absent"))).toEqual({ kind: "unavailable" });
  await writeFile(path.join(root, "file"), "");
  expect(await listLessons(path.join(root, "file"))).toEqual({ kind: "unavailable" });
  expect(await readLesson(path.join(root, "absent"), "valid")).toEqual({ kind: "unavailable" });
});
it.each(["../x", "..%2F", "a\\b", "A", "", "x".repeat(81)])("rejects slug %s before reading an unavailable root", async (slug) => {
  expect(isValidSlug(slug)).toBe(false);
  expect(await readLesson(path.join(root, "absent"), slug)).toEqual({ kind: "not-found" });
});
it("rejects missing lessons and directory symlinks", async () => {
  expect(await readLesson(root, "absent")).toEqual({ kind: "not-found" });
  const dir = await lesson("actual");
  await symlink(dir, path.join(root, "linked"), "junction");
  expect(await readLesson(root, "linked")).toEqual({ kind: "not-found" });
  expect(await listLessons(root)).toMatchObject({ kind: "ok", data: [{ slug: "actual" }] });
});
it("accepts a content root that is itself a symlink or junction", async () => {
  await lesson("actual");
  const linkedRoot = `${root}-link`;
  await symlink(root, linkedRoot, "junction");
  try {
    expect(await listLessons(linkedRoot)).toMatchObject({ kind: "ok", data: [{ slug: "actual" }] });
    expect(await readLesson(linkedRoot, "actual")).toMatchObject({ kind: "ok", data: { slug: "actual" } });
  } finally {
    await rm(linkedRoot, { force: true }); // chỉ gỡ link, không đụng thư mục đích
  }
});
it("resolves default, relative and absolute roots", () => {
  expect(resolveContentRoot(undefined, "/r")).toBe(path.resolve("/r", "content/lessons"));
  expect(resolveContentRoot(" ", "/r")).toBe(path.resolve("/r", "content/lessons"));
  expect(resolveContentRoot("local", "/r")).toBe(path.resolve("/r", "local"));
  expect(resolveContentRoot(root, "/r")).toBe(root);
});
