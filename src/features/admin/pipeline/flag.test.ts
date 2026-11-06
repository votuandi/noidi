import { afterEach, expect, it, vi } from "vitest";
import { pipelineEnabled } from "./flag";

afterEach(() => vi.unstubAllEnvs());
it("chỉ bật với đúng giá trị 1", () => {
  vi.stubEnv("NOIDI_ADMIN_PIPELINE", undefined);
  for (const value of [undefined, "", "0", "true", "yes", " 1"]) expect(pipelineEnabled(value)).toBe(false);
  expect(pipelineEnabled("1")).toBe(true);
});
