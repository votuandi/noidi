import { describe, expect, it } from "vitest";
import { previewLimitSeconds, shouldStopPreview } from "./preview";

describe("preview limit", () => {
  it("caps longer lessons at ten seconds", () => expect(previewLimitSeconds(17_051)).toBe(10));
  it("uses the whole duration of a short lesson", () => expect(previewLimitSeconds(4_000)).toBe(4));
  it("stops within the end tolerance", () => {
    expect(shouldStopPreview(9.96, 10)).toBe(true);
    expect(shouldStopPreview(9.9, 10)).toBe(false);
  });
});
