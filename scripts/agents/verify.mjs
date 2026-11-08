#!/usr/bin/env node
// Lệnh xác minh của /run-story, dùng chung trong và ngoài sandbox Codex.
// Sandbox Codex trên Windows chạy dưới user riêng nên npm/npx lỗi EPERM; gọi thẳng bằng node thì chạy được.
//
//   node scripts/agents/verify.mjs                  -> lint, types, test, schema, seed, skills, pipeline, build
//   node scripts/agents/verify.mjs types lint       -> chỉ các bước nêu tên
//   node scripts/agents/verify.mjs db              -> migration, pgTAP, test tích hợp DB, kiểu DB (cần Docker, npm run db:start)
//   node scripts/agents/verify.mjs e2e             -> Playwright (cần Postgres + Mailpit local, không chạy mặc định)
//
// In mỗi bước một dòng đạt/lỗi, kèm 60 dòng cuối khi lỗi. Mã thoát: 0 đạt · 1 có bước lỗi · 2 sai tham số.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const NEXT = "node_modules/next/dist/bin/next";
const PYTHON = process.platform === "win32" ? "pipeline/.venv/Scripts/python.exe" : "pipeline/.venv/bin/python";

// Mỗi bước là một chuỗi lệnh. typegen trước tsc vì checkout mới chưa có type Next sinh ra (LayoutProps...).
const STEPS = {
  lint: [["node_modules/eslint/bin/eslint.js"]],
  types: [[NEXT, "typegen"], ["node_modules/typescript/bin/tsc", "--noEmit"]],
  test: [["node_modules/vitest/vitest.mjs", "run"]],
  schema: [["packages/lesson-schema/scripts/check.mjs"]],
  seed: [["db/scripts/seed-sql.mjs", "--check"]],
  skills: [["scripts/agents/sync-skills.mjs", "--check"]],
  // Cần Docker và Postgres local đang chạy (npm run db:start); không chạy được trong sandbox Codex.
  db: [
    ["db/scripts/migrate.mjs"], ["db/scripts/test.mjs"], ["db/scripts/db-types.mjs", "--check"],
    ["node_modules/vitest/vitest.mjs", "run", ".db.test."],
  ],
  e2e: [["node_modules/@playwright/test/cli.js", "test"]],
  pipeline: [[PYTHON, "-m", "pytest"]],
  build: [[NEXT, "build"]],
};
const DEFAULT_STEPS = Object.keys(STEPS).filter((n) => n !== "db" && n !== "e2e");

const names = process.argv.slice(2);
const unknown = names.filter((n) => !(n in STEPS));
if (unknown.length) {
  console.error(`verify.mjs: bước không hợp lệ: ${unknown.join(", ")}. Hợp lệ: ${Object.keys(STEPS).join(", ")}`);
  process.exit(2);
}

let failed = false;
for (const name of names.length ? names : DEFAULT_STEPS) {
  const missing = STEPS[name].map(([script]) => script).find((script) => !fs.existsSync(path.join(ROOT, script)));
  if (missing) {
    if (name === "pipeline") {
      console.log("LỖI  pipeline: chưa có pipeline/.venv — cài uv (https://docs.astral.sh/uv/) rồi chạy: uv --directory pipeline sync");
    } else {
      console.log(`LỖI  ${name}: thiếu ${missing}, chạy npm install`);
    }
    failed = true;
    continue;
  }
  let run;
  // Sandbox Codex và user thật dùng chung %TEMP%\pytest-of-<tên> và pipeline/.pytest_cache nhưng khác quyền,
  // nên thư mục do bên này tạo khiến bên kia lỗi Access is denied. Tắt cache, dùng basetemp riêng mỗi lần chạy.
  const pytestTmp = name === "pipeline" ? fs.mkdtempSync(path.join(os.tmpdir(), "noidi-pytest-")) : null;
  for (const argv of STEPS[name]) {
    const isPython = argv[0] === PYTHON;
    const args = isPython ? [...argv.slice(1), "-p", "no:cacheprovider", `--basetemp=${path.join(pytestTmp, "t")}`] : argv;
    run = spawnSync(isPython ? path.join(ROOT, PYTHON) : process.execPath, args, {
      cwd: isPython ? path.join(ROOT, "pipeline") : ROOT,
      env: isPython ? { ...process.env, PYTHONUTF8: "1" } : name === "db" ? { ...process.env, NOIDI_DB_TESTS: "1" } : process.env,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (run.status !== 0) break;
  }
  if (pytestTmp) fs.rmSync(pytestTmp, { recursive: true, force: true });
  if (run.status === 0) {
    console.log(`ĐẠT  ${name}`);
    continue;
  }
  failed = true;
  console.log(`LỖI  ${name} (mã ${run.status ?? run.error?.code})`);
  console.log(`${run.stdout}${run.stderr}`.trim().split(/\r?\n/).slice(-60).join("\n"));
}

process.exit(failed ? 1 : 0);
