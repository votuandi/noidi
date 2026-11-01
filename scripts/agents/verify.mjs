#!/usr/bin/env node
// Lệnh xác minh của /run-story, dùng chung trong và ngoài sandbox Codex.
// Sandbox Codex trên Windows chạy dưới user riêng nên npm/npx lỗi EPERM; gọi thẳng bằng node thì chạy được.
//
//   node scripts/agents/verify.mjs                  -> lint, types, test, build
//   node scripts/agents/verify.mjs types lint       -> chỉ các bước nêu tên
//
// In mỗi bước một dòng đạt/lỗi, kèm 60 dòng cuối khi lỗi. Mã thoát: 0 đạt · 1 có bước lỗi · 2 sai tham số.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const STEPS = {
  lint: ["node_modules/eslint/bin/eslint.js"],
  types: ["node_modules/typescript/bin/tsc", "--noEmit"],
  test: ["node_modules/vitest/vitest.mjs", "run"],
  build: ["node_modules/next/dist/bin/next", "build"],
};

const names = process.argv.slice(2);
const unknown = names.filter((n) => !(n in STEPS));
if (unknown.length) {
  console.error(`verify.mjs: bước không hợp lệ: ${unknown.join(", ")}. Hợp lệ: ${Object.keys(STEPS).join(", ")}`);
  process.exit(2);
}

let failed = false;
for (const name of names.length ? names : Object.keys(STEPS)) {
  const [script, ...args] = STEPS[name];
  if (!fs.existsSync(path.join(ROOT, script))) {
    if (name !== "test") {
      console.log(`LỖI  ${name}: thiếu ${script}, chạy npm install`);
      failed = true;
    } else {
      console.log("BỎ QUA test: chưa cài Vitest");
    }
    continue;
  }
  const run = spawnSync(process.execPath, [script, ...args], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status === 0) {
    console.log(`ĐẠT  ${name}`);
    continue;
  }
  failed = true;
  console.log(`LỖI  ${name} (mã ${run.status ?? run.error?.code})`);
  console.log(`${run.stdout}${run.stderr}`.trim().split(/\r?\n/).slice(-60).join("\n"));
}

process.exit(failed ? 1 : 0);
