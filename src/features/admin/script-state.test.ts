import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalJson, scriptContentHash, scriptState } from "./script-state";

const fixture = JSON.parse(readFileSync("pipeline/tests/fixtures/approval/approved-script.json", "utf8"));

describe("script approval", () => {
  it("matches the Python fixture including escaped Unicode text", () => {
    expect(scriptContentHash(fixture)).toBe(fixture.approval.sha256);
    expect(scriptState(fixture)).toBe("approved");
  });
  it("detects edits and unapproved scripts", () => {
    const changed = structuredClone(fixture);
    changed.lines[0].text += "x";
    expect(scriptState(changed)).toBe("modified");
    expect(scriptState({ ...fixture, status: "draft" })).toBe("draft");
    expect(scriptState({ ...fixture, approval: undefined })).toBe("modified");
  });
  it("ignores object key order while preserving array order", () => {
    expect(scriptContentHash(Object.fromEntries(Object.entries(fixture).reverse()))).toBe(fixture.approval.sha256);
    expect(canonicalJson({ z: [{ b: 2, a: 1 }], a: 0 })).toBe('{"a":0,"z":[{"a":1,"b":2}]}');
  });
});
