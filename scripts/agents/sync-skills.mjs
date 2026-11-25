#!/usr/bin/env node
// Đồng bộ skill dùng chung từ docs/agents/skills/ (nguồn chuẩn) sang thư mục skill của từng agent.
//   claude → .claude/skills/<tên>/   ·   codex → .agents/skills/<tên>/   ·   antigravity → .agents/plugins/noidi/skills/<tên>/
// Danh sách và đích nằm trong docs/agents/skills/skills.json. Skill trong "local" (run-story, run-story-agy) là riêng từng agent.
//
//   node scripts/agents/sync-skills.mjs           -> chép đè các bản sao cho khớp nguồn, xóa skill thừa
//   node scripts/agents/sync-skills.mjs --check   -> chỉ kiểm tra; lệch thì thoát 1 (chạy trong npm run check)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = path.join(ROOT, "docs/agents/skills");
const TARGETS = {
  claude: path.join(ROOT, ".claude/skills"),
  codex: path.join(ROOT, ".agents/skills"),
  antigravity: path.join(ROOT, ".agents/plugins/noidi/skills"),
};
const check = process.argv.includes("--check");
const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

const manifest = JSON.parse(fs.readFileSync(path.join(SOURCE, "skills.json"), "utf8"));
const local = new Set(manifest.local ?? []);

function listFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join("/")];
  });
}

// So sánh không phân biệt CRLF/LF: checkout trên Windows có thể đổi xuống dòng.
const read = (file) => fs.readFileSync(file).toString("utf8").replace(/\r\n/g, "\n");

const problems = [];
for (const [name, { targets }] of Object.entries(manifest.skills)) {
  const src = path.join(SOURCE, name);
  const srcFiles = listFiles(src).sort();
  if (!srcFiles.includes("SKILL.md")) problems.push(`${name}: nguồn thiếu SKILL.md`);
  for (const agent of targets) {
    if (!TARGETS[agent]) {
      problems.push(`${name}: đích không hợp lệ "${agent}" (chỉ ${Object.keys(TARGETS).join(", ")})`);
      continue;
    }
    const dst = path.join(TARGETS[agent], name);
    const dstFiles = listFiles(dst).sort();
    const same = srcFiles.length === dstFiles.length
      && srcFiles.every((f, i) => f === dstFiles[i] && read(path.join(src, f)) === read(path.join(dst, f)));
    if (same) continue;
    if (check) {
      problems.push(`${rel(dst)} lệch với docs/agents/skills/${name}`);
    } else {
      fs.rmSync(dst, { recursive: true, force: true });
      fs.cpSync(src, dst, { recursive: true });
      console.log(`Đã chép ${name} → ${rel(dst)}`);
    }
  }
}

// Skill có trong thư mục agent nhưng không thuộc manifest (và không phải skill riêng) → thừa.
for (const [agent, dir] of Object.entries(TARGETS)) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || local.has(entry.name)) continue;
    const wanted = manifest.skills[entry.name]?.targets?.includes(agent);
    if (wanted) continue;
    const extra = rel(path.join(dir, entry.name));
    if (check) {
      problems.push(`${extra} không có trong docs/agents/skills/skills.json (cho ${agent})`);
    } else {
      fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
      console.log(`Đã xóa skill thừa ${extra}`);
    }
  }
}

if (problems.length) {
  for (const p of problems) console.error(`LỖI  ${p}`);
  console.error("Sửa skill ở docs/agents/skills/ rồi chạy: node scripts/agents/sync-skills.mjs");
  process.exit(1);
}
console.log(check ? "ĐẠT  skill của Claude Code và Codex khớp docs/agents/skills" : "ĐẠT  đã đồng bộ skill");
