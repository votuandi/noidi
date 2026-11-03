import fs from "node:fs";
import path from "node:path";
import { PACKAGE_DIR } from "./types.mjs";

/**
 * @typedef {{ name: string, data: unknown }} ValidFixture
 * @typedef {{ name: string, description: string, data: unknown, expectedErrorPath: string }} InvalidFixture
 */

/** Áp bản vá: set trước rồi remove. Cha của con trỏ phải tồn tại.
 * Không hỗ trợ ký tự thoát ~0, ~1 trong con trỏ JSON.
 * @param {unknown} base
 * @param {Record<string, unknown>} set
 * @param {string[]} remove
 */
export function applyPatch(base, set, remove) {
  const data = structuredClone(base);
  function locate(pointer) {
    if (!pointer.startsWith("/") || pointer.includes("~")) {
      throw new Error(`Con trỏ không được hỗ trợ: ${pointer}`);
    }
    const keys = pointer.slice(1).split("/");
    const key = keys.pop();
    let parent = data;
    for (const part of keys) {
      if (parent === null || typeof parent !== "object" || !Object.hasOwn(parent, part)) {
        throw new Error(`Cha của con trỏ không tồn tại: ${pointer}`);
      }
      parent = parent[part];
    }
    if (parent === null || typeof parent !== "object") {
      throw new Error(`Cha của con trỏ không tồn tại: ${pointer}`);
    }
    return { parent, key };
  }
  for (const [pointer, value] of Object.entries(set)) {
    const { parent, key } = locate(pointer);
    parent[key] = structuredClone(value);
  }
  for (const pointer of remove) {
    const { parent, key } = locate(pointer);
    if (Array.isArray(parent)) parent.splice(Number(key), 1);
    else delete parent[key];
  }
  return data;
}

/** @returns {{ valid: ValidFixture[], invalid: InvalidFixture[] }} */
export function loadFixtures() {
  const dir = path.join(PACKAGE_DIR, "fixtures");
  const read = (kind, name) => JSON.parse(fs.readFileSync(path.join(dir, kind, name), "utf8"));
  const names = (kind) => fs.readdirSync(path.join(dir, kind)).filter((name) => name.endsWith(".json")).sort();
  const valid = names("valid").map((name) => ({ name, data: read("valid", name) }));
  const invalid = names("invalid").map((name) => {
    const patch = read("invalid", name);
    return {
      name,
      description: patch.description,
      data: applyPatch(read("valid", patch.base), patch.set, patch.remove),
      expectedErrorPath: patch.expectedErrorPath,
    };
  });
  return { valid, invalid };
}
