import { describe, expect, it, vi } from "vitest";
import { accentLabel, topicLabel } from "../../content/library";
import { CEFRS, EMPTY_FILTERS, FILTER_STORAGE_KEY, durationBucket, filterLessons, filterOptions, formatDuration, parseFilters, readStoredFilters, serializeFilters, sortLessons, writeStoredFilters, type LibraryLessonBase } from "./filters";

const lessons: LibraryLessonBase[] = [
  { id: "a", slug: "a", title: "B", situation: null, topic: "meetings", cefr: "B1", accent: "en-US", durationMs: 30_000, wpm: 120 },
  { id: "b", slug: "b", title: "A", situation: null, topic: "calls", cefr: "A2", accent: "en-IN", durationMs: 100_000, wpm: 120 },
];
describe("library filters", () => {
  it("keeps unknown labels unchanged, including inherited property names", () => {
    expect(topicLabel("custom-topic")).toBe("custom-topic");
    expect(topicLabel("constructor")).toBe("constructor");
    expect(accentLabel("en-XX")).toBe("en-XX");
  });
  it("parses and round trips valid values", () => {
    const f = { topic: "small-talk", cefr: "B1", accent: "en-US", duration: "short" } as const;
    expect(parseFilters(new URLSearchParams(serializeFilters(f)))).toEqual(f);
    expect(serializeFilters(f)).toBe("topic=small-talk&cefr=B1&accent=en-US&duration=short");
  });
  it("rejects invalid values", () => {
    expect(parseFilters(new URLSearchParams("cefr=Z9&accent=vi&duration=x&topic=Bad Slug"))).toEqual(EMPTY_FILTERS);
    expect(parseFilters(new URLSearchParams({ topic: "a".repeat(81) })).topic).toBeNull();
    expect(serializeFilters(EMPTY_FILTERS)).toBe("");
  });
  it("uses exact duration boundaries", () => {
    expect([59_999, 60_000, 120_000, 120_001].map(durationBucket)).toEqual(["short", "medium", "medium", "long"]);
    expect(formatDuration(17051)).toBe("0:17");
  });
  it("filters each group and combines them with AND", () => {
    for (const query of ["topic=meetings", "cefr=B1", "accent=en-US", "duration=short", "topic=meetings&cefr=B1"]) {
      expect(filterLessons(lessons, parseFilters(new URLSearchParams(query)))).toEqual([lessons[0]]);
    }
    expect(filterLessons(lessons, parseFilters(new URLSearchParams("topic=calls&cefr=B1")))).toEqual([]);
  });
  it("only offers populated duration buckets and sorts a copy", () => {
    expect(filterOptions(lessons).durations).toEqual(["short", "medium"]);
    expect(filterOptions(lessons).cefrs).toEqual(CEFRS);
    expect(sortLessons(lessons).map(l => l.id)).toEqual(["b", "a"]);
    expect(lessons[0].id).toBe("a");
  });
  it("handles blocked, absent, and invalid storage", () => {
    expect(readStoredFilters({ getItem: () => { throw Error(); } })).toBeNull();
    expect(readStoredFilters({ getItem: () => "rubbish" })).toBeNull();
    expect(readStoredFilters(null)).toBeNull();
    expect(readStoredFilters({ getItem: () => "cefr=B2" })?.cefr).toBe("B2");
    const removeItem = vi.fn(), setItem = vi.fn(() => { throw Error(); });
    writeStoredFilters({ removeItem, setItem }, EMPTY_FILTERS);
    expect(removeItem).toHaveBeenCalledWith(FILTER_STORAGE_KEY);
    expect(() => writeStoredFilters({ removeItem, setItem }, { ...EMPTY_FILTERS, cefr: "B1" })).not.toThrow();
  });
});

describe("filterOptions giữ giá trị đang chọn", () => {
  it("thêm chủ đề, giọng, thời lượng đang chọn dù không còn bài", () => {
    const options = filterOptions(lessons, { topic: "zz-unknown", cefr: null, accent: "en-ZZ", duration: "long" });
    expect(options.topics).toContain("zz-unknown");
    expect(options.accents).toContain("en-ZZ");
    expect(options.durations).toContain("long");
    expect(new Set(options.topics).size).toBe(options.topics.length);
  });
});
