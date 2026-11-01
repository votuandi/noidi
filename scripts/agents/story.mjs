#!/usr/bin/env node
// Công cụ tra cứu story cho playbook /run-story (dùng chung cho Claude Code và Codex).
// Không phụ thuộc thư viện ngoài, không gọi mạng.
//
//   node scripts/agents/story.mjs resolve e01-us02     -> JSON: id, file, branch, workDir, phase gợi ý...
//   node scripts/agents/story.mjs status  e01-us02 cooking
//   node scripts/agents/story.mjs list [--sprint S0] [--status todo]
//   node scripts/agents/story.mjs next                  -> story tiếp theo nên làm
//   node scripts/agents/story.mjs mark <file> <key> <value>  -> sửa frontmatter của plan/cooking/review

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STORIES = path.join(ROOT, "docs/plan/stories");
const WORK = path.join(ROOT, "docs/work");
const STATUSES = ["todo", "planning", "cooking", "implementing", "in-review", "done", "blocked"];
const SPRINT_ORDER = ["S0", "S1", "S2", "S3", "S4", "S5", "S6"];

function fail(msg) {
  console.error(`story.mjs: ${msg}`);
  process.exit(1);
}

// Chấp nhận: e01-us02, E1-US2, e1us2, US-102, us102, 102, E01-US02
export function normalizeId(input) {
  const raw = String(input || "").trim().toLowerCase();
  let m = raw.match(/^e0*(\d)\s*[-_ ]?\s*us0*(\d{1,2})$/);
  if (m) return `E0${m[1]}-US${m[2].padStart(2, "0")}`;
  m = raw.match(/^(?:us[-_ ]?)?(\d)(\d{2})$/);
  if (m) return `E0${m[1]}-US${m[2]}`;
  return null;
}

function parseFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const data = {};
  if (!m) return { data, body: text, raw: "" };
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith("[") && v.endsWith("]")) {
      v = v.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean);
    } else if (/^".*"$/.test(v)) {
      v = v.slice(1, -1);
    }
    data[kv[1]] = v;
  }
  return { data, body: text.slice(m[0].length), raw: m[1] };
}

function setFrontmatterKey(file, key, value) {
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) fail(`${file} không có frontmatter`);
  const lines = m[1].split("\n");
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (i >= 0) lines[i] = `${key}: ${value}`;
  else lines.push(`${key}: ${value}`);
  fs.writeFileSync(file, `---\n${lines.join("\n")}\n---\n${text.slice(m[0].length)}`);
}

function slugify(s) {
  return s
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .split("-")
    .reduce(
      (acc, word) => (acc.full || `${acc.text}-${word}`.length > 37 ? { ...acc, full: true } : { text: acc.text ? `${acc.text}-${word}` : word, full: false }),
      { text: "", full: false },
    ).text;
}

function loadStory(id) {
  const file = path.join(STORIES, `${id}.md`);
  if (!fs.existsSync(file)) return null;
  const { data } = parseFrontmatter(fs.readFileSync(file, "utf8"));
  return { ...data, file: path.relative(ROOT, file) };
}

function allStories() {
  return fs
    .readdirSync(STORIES)
    .filter((f) => /^E\d\d-US\d\d\.md$/.test(f))
    .sort()
    .map((f) => loadStory(f.replace(/\.md$/, "")));
}

function workState(id) {
  const dir = path.join(WORK, id);
  const read = (name) => {
    const f = path.join(dir, name);
    if (!fs.existsSync(f)) return null;
    return { file: path.relative(ROOT, f), ...parseFrontmatter(fs.readFileSync(f, "utf8")).data };
  };
  return { dir: path.relative(ROOT, dir), plan: read("plan.md"), cooking: read("cooking.md"), review: read("review.md") };
}

function suggestPhase(story, work) {
  if (story.status === "done") return "done";
  if (!work.plan || work.plan.status !== "approved") return "plan";
  if (!work.cooking || !["approved", "implemented"].includes(work.cooking.status)) return "cook";
  if (work.cooking.status !== "implemented") return "implement";
  if (!work.review) return "pr";
  if (work.review.verdict !== "approved") return "review";
  return "close";
}

function resolve(input) {
  const id = normalizeId(input);
  if (!id) fail(`không hiểu ID "${input}". Ví dụ hợp lệ: e01-us02, US-102`);
  const story = loadStory(id);
  if (!story) fail(`không có story ${id} trong docs/plan/stories`);
  const work = workState(id);
  const deps = (story.depends_on || []).map((d) => ({ id: d, status: loadStory(d)?.status ?? "unknown" }));
  const slug = slugify(story.title);
  return {
    id,
    alias: story.alias,
    title: story.title,
    epic: story.epic,
    priority: story.priority,
    points: Number(story.points),
    sprint: story.sprint,
    status: story.status,
    file: story.file,
    depends_on: deps,
    unfinished_deps: deps.filter((d) => d.status !== "done").map((d) => d.id),
    branch: `story/${id.toLowerCase()}-${slug}`,
    work,
    suggested_phase: suggestPhase(story, work),
  };
}

const [cmd, ...args] = process.argv.slice(2);

switch (cmd) {
  case "resolve": {
    console.log(JSON.stringify(resolve(args[0]), null, 2));
    break;
  }
  case "status": {
    const id = normalizeId(args[0]);
    const status = args[1];
    if (!id) fail("thiếu hoặc sai ID");
    if (!STATUSES.includes(status)) fail(`trạng thái phải là một trong: ${STATUSES.join(", ")}`);
    const story = loadStory(id);
    if (!story) fail(`không có story ${id}`);
    setFrontmatterKey(path.join(ROOT, story.file), "status", status);
    console.log(`${id}: ${story.status} -> ${status}`);
    break;
  }
  case "mark": {
    const [file, key, value] = args;
    if (!file || !key || value === undefined) fail("cách dùng: mark <file> <key> <value>");
    setFrontmatterKey(path.resolve(ROOT, file), key, value);
    console.log(`${file}: ${key} = ${value}`);
    break;
  }
  case "list": {
    const opt = (name) => {
      const i = args.indexOf(name);
      return i >= 0 ? args[i + 1] : null;
    };
    const sprint = opt("--sprint");
    const status = opt("--status");
    const rows = allStories().filter((s) => (!sprint || s.sprint === sprint) && (!status || s.status === status));
    console.log("| ID | Story | Sprint | Điểm | Trạng thái |\n| --- | --- | --- | --- | --- |");
    for (const s of rows) console.log(`| ${s.id} | ${s.title} | ${s.sprint} | ${s.points} | ${s.status} |`);
    break;
  }
  case "next": {
    const stories = allStories();
    const statusOf = Object.fromEntries(stories.map((s) => [s.id, s.status]));
    const ready = stories
      .filter((s) => s.status === "todo" && (s.depends_on || []).every((d) => statusOf[d] === "done"))
      .sort((a, b) => SPRINT_ORDER.indexOf(a.sprint) - SPRINT_ORDER.indexOf(b.sprint) || a.id.localeCompare(b.id));
    if (!ready.length) console.log("Không có story nào sẵn sàng (mọi story todo đều còn phụ thuộc chưa xong).");
    else console.log(ready.slice(0, 5).map((s) => `${s.id} · ${s.title} (${s.sprint}, ${s.points} điểm)`).join("\n"));
    break;
  }
  default:
    console.log("Lệnh: resolve <id> | status <id> <status> | mark <file> <key> <value> | list [--sprint S0] [--status todo] | next");
}
