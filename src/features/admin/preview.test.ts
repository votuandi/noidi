import { expect, it } from "vitest";
import { choosePreviewSource, localSegments } from "./preview";
it("selects local by default, explicit DB when available, and handles absence", () => {
  expect(choosePreviewSource({ requested: null, hasLocal: true, hasDb: true })).toBe("local");
  expect(choosePreviewSource({ requested: "db", hasLocal: true, hasDb: true })).toBe("db");
  expect(choosePreviewSource({ requested: null, hasLocal: false, hasDb: true })).toBe("db");
  expect(choosePreviewSource({ requested: null, hasLocal: false, hasDb: false })).toBeNull();
  expect(choosePreviewSource({ requested: "db", hasLocal: true, hasDb: false })).toBe("local");
});
it("maps names, falls back to speaker ID, sorts and skips empty timings", () => {
  const line = { id: "1", speaker: "A", startMs: 0, endMs: 100, text: "Hello", words: [] };
  expect(localSegments([line, { ...line, id: "2", speaker: "B", startMs: 200, endMs: 300 }, { ...line, endMs: 0 }], [{ id: "A", name: "Priya" }])).toEqual([{ id: "1", speaker: "A", speakerLabel: "Priya", startMs: 0, endMs: 100, text: "Hello", vi: null, words: [] }, { id: "2", speaker: "B", speakerLabel: "Người nói B", startMs: 200, endMs: 300, text: "Hello", vi: null, words: [] }]);
});
