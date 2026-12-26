import { expect, it } from "vitest";
import { buildDueQueue, filterNotebookItems, requeueAgainCard, splitHighlightParts, type VocabNotebookItem } from "./notebook-filter";

const now = new Date(1000);
const card: VocabNotebookItem = {
  id: "a", term: "Deadline", meaningVi: "Hạn chót", contextText: "Meet the deadline",
  lessonId: "1", dueAt: now.toISOString(), createdAt: now.toISOString(),
  lessonSlug: null, lessonTitle: null, ipa: null, meaningSource: null, audioUrl: null,
  startMs: null, endMs: null, lessonDurationMs: null, ease: 2.5, intervalDays: 0,
};
const other = { ...card, id: "b", term: "run", meaningVi: null, contextText: null, lessonId: "2", dueAt: new Date(2000).toISOString() };
const items = [other, card];

it.each([" deadline ", "HẠN", "MEET"])("searches %s", query => {
  expect(filterNotebookItems(items, { query, lessonId: "all", status: "all", now })).toEqual([card]);
});
it("combines lesson and due filters", () => {
  const options = { query: "", lessonId: "2", now };
  expect(filterNotebookItems(items, { ...options, status: "due" })).toEqual([]);
  expect(filterNotebookItems(items, { ...options, status: "scheduled" })).toEqual([other]);
});
it("orders due cards and limits batches", () => {
  const older = { ...card, createdAt: new Date(0).toISOString() };
  const first = { ...card, dueAt: older.createdAt };
  expect(buildDueQueue([...items, older, first], now)).toEqual([first, older, card]);
  expect(buildDueQueue(Array(25).fill(card), now)).toHaveLength(20);
});
it("repeats after two intervening cards or at the end", () => {
  expect(requeueAgainCard([card, other, other, other], 0)).toEqual([card, other, other, card, other]);
  expect(requeueAgainCard(items, 1)).toEqual([...items, card]);
});
it("highlights only the first literal match", () => {
  expect(splitHighlightParts("Use C++ or C++", "c++")).toEqual([
    { text: "Use ", match: false }, { text: "C++", match: true }, { text: " or C++", match: false },
  ]);
});
