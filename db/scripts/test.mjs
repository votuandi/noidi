// Chạy test pgTAP trong db/tests (thay `supabase test db`). Mỗi file tự begin … rollback nên không để lại dữ liệu.
// Cần Postgres có extension pgtap (image của compose.yaml đã cài).
import fs from "node:fs";
import path from "node:path";
import { connect, main, ROOT } from "./lib.mjs";

const TEST_DIR = path.join(ROOT, "db/tests");

await main(async () => {
  const files = fs.readdirSync(TEST_DIR).filter((name) => name.endsWith(".test.sql")).sort();
  const client = await connect();
  let failed = 0, passed = 0;
  try {
    await client.query("create schema if not exists tap");
    await client.query("create extension if not exists pgtap schema tap");
    await client.query("grant usage on schema tap to noidi_app");
    for (const name of files) {
      const sql = fs.readFileSync(path.join(TEST_DIR, name), "utf8");
      const lines = [];
      try {
        await client.query("set search_path = public, tap");
        const results = await client.query(sql);
        for (const result of [results].flat()) {
          for (const row of result.rows ?? []) {
            for (const value of Object.values(row)) if (typeof value === "string") lines.push(...value.split("\n"));
          }
        }
      } catch (error) {
        await client.query("rollback").catch(() => {});
        console.log(`LỖI  ${name}: ${error.message}`);
        failed++;
        continue;
      } finally {
        await client.query("reset search_path").catch(() => {});
      }
      const plan = Number(lines.find((line) => /^1\.\.\d+$/.test(line))?.slice(3));
      const oks = lines.filter((line) => /^ok \d+/.test(line)).length;
      const notOks = lines.filter((line) => /^not ok \d+/.test(line));
      if (!plan || notOks.length || oks !== plan) {
        failed++;
        console.log(`LỖI  ${name}: ${oks}/${plan || "?"} đạt`);
        for (const line of lines.filter((line) => /^not ok|^#/.test(line))) console.log(`     ${line}`);
      } else {
        passed++;
        console.log(`ĐẠT  ${name} (${plan})`);
      }
    }
  } finally {
    await client.end();
  }
  if (failed) throw new Error(`${failed}/${files.length} file test DB lỗi`);
  console.log(`ĐẠT  ${passed} file test DB`);
});
