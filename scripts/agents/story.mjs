#!/usr/bin/env node
// Công cụ tra cứu story cho playbook /run-story (dùng chung cho Claude Code và Codex).
// Không phụ thuộc thư viện ngoài, không gọi mạng.
//
//   node scripts/agents/story.mjs resolve e01-us02     -> JSON: id, file, branch, workDir, phase gợi ý...
//   node scripts/agents/story.mjs resolve next         -> như trên cho story nên làm (ưu tiên story dở dang) + mục "picked"
//   node scripts/agents/story.mjs status  e01-us02 cooking
//   node scripts/agents/story.mjs list [--sprint S0] [--status todo]
//   node scripts/agents/story.mjs next                  -> story tiếp theo nên làm
//   node scripts/agents/story.mjs mark <file> <key> <value>  -> sửa frontmatter của plan/cooking/review
//   node scripts/agents/story.mjs cleanup               -> sau khi PR merge: về main, pull, xóa nhánh story/* đã merge (git branch -d)

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STORIES = path.join(ROOT, "docs/plan/stories");
const WORK = path.join(ROOT, "docs/work");
const STATUSES = ["todo", "planning", "cooking", "implementing", "in-review", "done", "blocked"];
const SPRINT_ORDER = ["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7"];

// Thứ tự làm: sprint → `order` trong frontmatter (thứ tự toàn cục ở 05-roadmap.md) → ID.
function byPlan(a, b) {
  const order = (s) => (s.order == null || s.order === "" ? Infinity : Number(s.order));
  return SPRINT_ORDER.indexOf(a.sprint) - SPRINT_ORDER.indexOf(b.sprint) || order(a) - order(b) || a.id.localeCompare(b.id);
}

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

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

function parseFrontmatter(text) {
  const m = text.match(FRONTMATTER);
  const data = {};
  if (!m) return { data, body: text, raw: "" };
  for (const line of m[1].split(/\r?\n/)) {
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
  const m = text.match(FRONTMATTER);
  if (!m) fail(`${file} không có frontmatter`);
  const lines = m[1].split(/\r?\n/);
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
  if (!work.cooking.pr) return "pr";
  if (work.review?.verdict !== "approved") return "review";
  return "close";
}

function resolve(input) {
  const id = normalizeId(input);
  if (!id) fail(`không hiểu ID "${input}". Ví dụ hợp lệ: e01-us02, US-102`);
  const story = loadStory(id);
  if (!story) fail(`không có story ${id} trong docs/plan/stories`);
  const work = workState(id);
  const deps = (story.depends_on || []).map((d) => ({ id: d, status: statusOnBase(d) }));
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

// ---------- Chọn story tiếp theo: ưu tiên story đang làm dở trên nhánh story/* ----------

function git(...argv) {
  try {
    return execFileSync("git", argv, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function baseRef() {
  return git("rev-parse", "--verify", "--quiet", "origin/main") ? "origin/main" : "main";
}

function storyOnRef(ref, id) {
  const text = git("show", `${ref}:docs/plan/stories/${id}.md`);
  return text ? parseFrontmatter(`${text}\n`).data : null;
}

// Trạng thái trên main quyết định phụ thuộc đã xong chưa: file đang mở có thể cũ (chưa pull) hoặc là nhánh chưa merge.
function statusOnBase(id) {
  return storyOnRef(baseRef(), id)?.status ?? loadStory(id)?.status ?? "unknown";
}

function storiesOnBase() {
  const base = baseRef();
  const names = git("ls-tree", "--name-only", base, "docs/plan/stories/");
  if (names === null) return allStories();
  return names
    .split("\n")
    .map((f) => path.posix.basename(f))
    .filter((f) => /^E\d\d-US\d\d\.md$/.test(f))
    .sort()
    .map((f) => {
      const id = f.replace(/\.md$/, "");
      return { ...storyOnRef(base, id), id };
    });
}

// Các nhánh story/* (local và origin) chưa được merge vào main, kèm trạng thái story trên chính nhánh đó.
function storyBranches() {
  const base = baseRef();
  const refs = (git("for-each-ref", "--format=%(refname)", "refs/heads/story", "refs/remotes/origin/story") || "")
    .split("\n")
    .filter(Boolean);
  const current = git("rev-parse", "--abbrev-ref", "HEAD");
  const byId = new Map();
  for (const ref of refs) {
    const name = ref.replace(/^refs\/(heads|remotes\/origin)\//, "");
    const m = name.match(/^story\/(e\d\d-us\d\d)/);
    if (!m) continue;
    const id = normalizeId(m[1]);
    const onBase = storyOnRef(base, id)?.status;
    if (onBase === "done") continue; // đã merge, kể cả kiểu squash
    // Nhánh mới chưa commit cũng là tổ tiên của main; story trên main còn todo nghĩa là nhánh chưa từng merge.
    if (onBase !== "todo" && git("merge-base", "--is-ancestor", ref, base) !== null) continue;
    const local = ref.startsWith("refs/heads/");
    const isCurrent = local && name === current;
    // Nhánh đang đứng: đọc file đang mở để thấy cả trạng thái chưa commit.
    const status = (isCurrent ? loadStory(id)?.status : storyOnRef(ref, id)?.status) ?? "unknown";
    const prev = byId.get(id);
    if (!prev || (local && !prev.local)) {
      byId.set(id, { id, branch: name, local, status, current: isCurrent });
    }
  }
  return [...byId.values()];
}

// Nhánh story/* ở local mà story đã `done` trên main (PR đã merge) — cần dọn bằng lệnh `cleanup`.
function mergedLocalBranches() {
  const base = baseRef();
  return (git("for-each-ref", "--format=%(refname:short)", "refs/heads/story") || "")
    .split("\n")
    .filter(Boolean)
    .filter((name) => {
      const m = name.match(/^story\/(e\d\d-us\d\d)/);
      return m && storyOnRef(base, normalizeId(m[1]))?.status === "done";
    });
}

// Story todo chưa sẵn sàng vì phụ thuộc chưa xong trên main — để giải thích vì sao không được đề xuất.
function blockedStories(stories, statusOf, limit = 5) {
  return stories
    .filter((s) => s.status === "todo")
    .map((s) => ({ id: s.id, title: s.title, sprint: s.sprint, order: s.order, waiting_for: (s.depends_on || []).filter((d) => statusOf[d] !== "done") }))
    .filter((s) => s.waiting_for.length)
    .sort(byPlan)
    .slice(0, limit);
}

function cleanupMerged() {
  const merged = mergedLocalBranches();
  if (!merged.length) {
    console.log("Không có nhánh story nào đã merge cần dọn.");
    return;
  }
  const current = git("rev-parse", "--abbrev-ref", "HEAD");
  if (merged.includes(current)) {
    if (git("status", "--porcelain")) fail(`đang ở ${current} và còn thay đổi chưa commit — commit hoặc stash trước khi dọn`);
    execFileSync("git", ["switch", "main"], { cwd: ROOT, stdio: "inherit" });
  }
  if ((git("rev-parse", "--abbrev-ref", "HEAD") || "") === "main") {
    execFileSync("git", ["pull", "--ff-only"], { cwd: ROOT, stdio: "inherit" });
  }
  for (const name of merged) {
    // -d (không phải -D): git từ chối xóa nếu nhánh chưa thật sự nằm trong main, ví dụ PR squash.
    const ok = git("branch", "-d", name) !== null;
    console.log(ok ? `Đã xóa nhánh ${name}` : `Giữ ${name}: git báo chưa merge (squash?) — kiểm tra rồi xóa tay bằng git branch -D`);
  }
}

export function pickNext() {
  const branches = storyBranches();
  const active = branches.filter((b) => ["planning", "cooking", "implementing", "in-review", "todo", "blocked", "unknown"].includes(b.status));
  const waitingMerge = branches.filter((b) => b.status === "done").map((b) => b.id);
  const mergedLocal = mergedLocalBranches();
  const withTitle = (b) => ({ ...b, title: loadStory(b.id)?.title });

  const current = active.find((b) => b.current);
  if (current) return { kind: "resume", id: current.id, reason: `Đang ở nhánh ${current.branch} (trạng thái ${current.status}).`, waiting_merge: waitingMerge, merged_local: mergedLocal };
  if (active.length === 1) {
    const b = active[0];
    return { kind: "resume", id: b.id, reason: `Story đang làm dở trên nhánh ${b.branch} (trạng thái ${b.status}).`, waiting_merge: waitingMerge, merged_local: mergedLocal };
  }
  if (active.length > 1) {
    return { kind: "choose", id: null, reason: `Có ${active.length} story đang làm dở — cần chọn một.`, candidates: active.map(withTitle), waiting_merge: waitingMerge, merged_local: mergedLocal };
  }

  const stories = storiesOnBase();
  const statusOf = Object.fromEntries(stories.map((s) => [s.id, s.status]));
  const ready = stories
    .filter((s) => s.status === "todo" && !waitingMerge.includes(s.id) && (s.depends_on || []).every((d) => statusOf[d] === "done"))
    .sort(byPlan);
  if (ready.length) {
    const s = ready[0];
    return {
      kind: "new",
      id: s.id,
      reason: `Story sẵn sàng đầu tiên theo sprint (${s.sprint}); mọi phụ thuộc đã xong trên main.`,
      alternatives: ready.slice(1, 3).map((r) => ({ id: r.id, title: r.title, sprint: r.sprint })),
      blocked: blockedStories(stories, statusOf),
      waiting_merge: waitingMerge,
      merged_local: mergedLocal,
    };
  }
  return {
    kind: "none",
    id: null,
    reason: waitingMerge.length
      ? `Không còn story nào sẵn sàng. Merge PR của ${waitingMerge.join(", ")} để mở khóa story tiếp theo.`
      : "Không còn story nào sẵn sàng (story todo còn lại đều có phụ thuộc chưa xong).",
    blocked: blockedStories(stories, statusOf),
    waiting_merge: waitingMerge,
    merged_local: mergedLocal,
  };
}

const [cmd, ...args] = process.argv.slice(2);

switch (cmd) {
  case "resolve": {
    if (String(args[0] || "").trim().toLowerCase() === "next") {
      const pick = pickNext();
      const out = pick.id ? { ...resolve(pick.id), picked: pick } : { id: null, picked: pick };
      console.log(JSON.stringify(out, null, 2));
      break;
    }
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
    const rows = allStories().sort(byPlan).filter((s) => (!sprint || s.sprint === sprint) && (!status || s.status === status));
    console.log("| ID | Story | Sprint | Điểm | Trạng thái |\n| --- | --- | --- | --- | --- |");
    for (const s of rows) console.log(`| ${s.id} | ${s.title} | ${s.sprint} | ${s.points} | ${s.status} |`);
    break;
  }
  case "next": {
    const p = pickNext();
    const label = { resume: "Làm tiếp", new: "Bắt đầu", choose: "Chọn một", none: "Không có" }[p.kind];
    console.log(`${label}: ${p.id ?? "—"}${p.id ? ` · ${loadStory(p.id).title}` : ""}`);
    console.log(p.reason);
    for (const c of p.candidates || []) console.log(`  - ${c.id} · ${c.title} (${c.branch}, ${c.status})`);
    for (const a of p.alternatives || []) console.log(`  thay thế: ${a.id} · ${a.title} (${a.sprint})`);
    for (const b of p.blocked || []) console.log(`  chưa sẵn sàng: ${b.id} · ${b.title} (${b.sprint}) — chờ ${b.waiting_for.join(", ")}`);
    if (p.waiting_merge?.length && p.kind !== "none") console.log(`Chờ bạn merge PR: ${p.waiting_merge.join(", ")}`);
    if (p.merged_local?.length) console.log(`Nhánh đã merge còn ở local: ${p.merged_local.join(", ")} — dọn bằng: node scripts/agents/story.mjs cleanup`);
    break;
  }
  case "cleanup": {
    cleanupMerged();
    break;
  }
  default:
    console.log("Lệnh: resolve <id|next> | status <id> <status> | mark <file> <key> <value> | list [--sprint S0] [--status todo] | next | cleanup");
}
