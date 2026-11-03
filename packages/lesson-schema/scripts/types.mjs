// Sinh kiểu TypeScript từ lesson.schema.json. Dùng chung cho generate.mjs và check.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "json-schema-to-typescript";

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SCHEMA_FILE = path.join(PACKAGE_DIR, "lesson.schema.json");
export const GENERATED_FILE = path.join(PACKAGE_DIR, "src", "lesson.generated.ts");

const BANNER = "/* Sinh tự động từ lesson.schema.json bằng `npm run schema:generate`. Không sửa tay. */";

export function readSchema() {
  return JSON.parse(fs.readFileSync(SCHEMA_FILE, "utf8"));
}

export async function generateTypes() {
  // compile có thể sửa object đầu vào nên truyền bản sao.
  return compile(structuredClone(readSchema()), "Lesson", { bannerComment: BANNER, additionalProperties: false });
}
