import fs from "node:fs";
import Ajv from "ajv";
import { generateTypes, GENERATED_FILE, readSchema } from "./types.mjs";
import { loadFixtures } from "./fixtures.mjs";

let failed = false;
let validate;
try {
  const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
  validate = ajv.compile(readSchema());
  console.log("ĐẠT  schema hợp lệ (draft-07)");
} catch (error) {
  failed = true;
  console.error(`LỖI  schema: ${error.message}`);
}

try {
  const expected = (await generateTypes()).replace(/\r\n/g, "\n");
  const actual = fs.readFileSync(GENERATED_FILE, "utf8").replace(/\r\n/g, "\n");
  if (actual !== expected) {
    throw new Error("src/lesson.generated.ts lệch với lesson.schema.json — chạy npm run schema:generate");
  }
  console.log("ĐẠT  kiểu TS khớp schema");
} catch (error) {
  failed = true;
  console.error(`LỖI  ${error.message}`);
}

try {
  if (!validate) throw new Error("không thể kiểm tra fixture vì schema không hợp lệ");
  const { valid, invalid } = loadFixtures();
  const failures = [];
  for (const fixture of valid) {
    if (!validate(fixture.data)) {
      failures.push(`${fixture.name}: ${validate.errors.map((e) => `${e.instancePath} ${e.message}`).join("; ")}`);
    }
  }
  for (const fixture of invalid) {
    const ok = validate(fixture.data);
    if (ok || !validate.errors.some((e) => e.instancePath === fixture.expectedErrorPath)) {
      const details = (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join("; ");
      failures.push(`${fixture.name}: ${ok ? "bản vá sai lại hợp lệ" : details}`);
    }
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log(`ĐẠT  fixture: ${valid.length} đúng, ${invalid.length} sai`);
} catch (error) {
  failed = true;
  console.error(`LỖI  fixture: ${error.message}`);
}

if (failed) process.exit(1);
