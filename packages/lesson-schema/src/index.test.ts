import { describe, expect, it } from "vitest";
import { loadFixtures } from "../scripts/fixtures.mjs";
import { validateLesson } from "./index";

const { valid, invalid } = loadFixtures();

describe("validateLesson", () => {
  it.each(valid)("chấp nhận $name", ({ data }) => {
    const result = validateLesson(data);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Fixture đúng bị từ chối");
    expect(result.lesson.id).toBe((data as { id: string }).id);
  });

  it.each(invalid)("từ chối $name đúng vị trí", ({ data, expectedErrorPath }) => {
    const result = validateLesson(data);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Fixture sai được chấp nhận");
    expect(result.errors.some((error) => error.path === expectedErrorPath)).toBe(true);
    for (const error of result.errors) {
      expect(typeof error.message).toBe("string");
      expect(error.message.length).toBeGreaterThan(0);
    }
  });

  it.each([{ data: null }, { data: "abc" }, { data: [] }])("từ chối đầu vào không phải object: $data", ({ data }) => {
    const result = validateLesson(data);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Đầu vào sai được chấp nhận");
    expect(result.errors.length).toBeGreaterThan(0);
    for (const error of result.errors) {
      expect(typeof error.message).toBe("string");
      expect(error.message.length).toBeGreaterThan(0);
    }
  });
});
