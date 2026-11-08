import { afterEach, expect, it, vi } from "vitest";
import { knownKey, readKnown, writeKnown } from "./known-storage";
afterEach(() => vi.unstubAllGlobals());
it("handles unavailable storage, corrupt JSON and invalid schema", () => {
  const getItem = vi.fn(); vi.stubGlobal("localStorage", { getItem });
  getItem.mockImplementation(() => { throw new Error("blocked"); }); expect(readKnown("a")).toEqual(new Set());
  for (const data of ["{", "{}", '[1]', JSON.stringify(Array(11).fill("a"))]) { getItem.mockReturnValue(data); expect(readKnown("a")).toEqual(new Set()); }
  getItem.mockReturnValue('["finished"]'); expect(readKnown("a")).toEqual(new Set(["finished"]));
  expect(getItem).toHaveBeenLastCalledWith(knownKey("a"));
});
it("writes terms and tolerates storage failure", () => {
  const setItem = vi.fn(); vi.stubGlobal("localStorage", { setItem });
  writeKnown("a", new Set(["finished"])); expect(setItem).toHaveBeenCalledWith("noidi.vocab.known.a", '["finished"]');
  setItem.mockImplementation(() => { throw new Error("blocked"); }); expect(() => writeKnown("a", new Set())).not.toThrow();
});
