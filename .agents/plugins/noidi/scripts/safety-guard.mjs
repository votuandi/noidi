#!/usr/bin/env node
// PreToolUse safety guard cho Google Antigravity trên repo NóiĐi.
// Chặn cứng các thao tác cấm trong AGENTS.md (tương đương danh sách deny của .claude/settings.json):
//   - git push --force / -f (ngoại lệ duy nhất: --force-with-lease lên nhánh story/*)
//   - git push lên main (kể cả refs/heads/main hoặc <ref>:main)
//   - gh pr merge
//   - đọc/sửa file .env* chứa bí mật (cho phép .env.example, .env.sample, .env.template)
//
// PreToolUse trong Antigravity yêu cầu trường `decision` ("allow" | "deny" | "ask" | "force_ask"):
//   - File trong workspace / artifact dir (không phải .env* bí mật) → "allow"
//   - File ngoài workspace → "ask" (không tự mở rộng quyền truy cập ngoài repo)
//   - run_command trong sandbox → "allow"
//   - run_command ngoài sandbox (bypassSandbox / BypassSandbox = true) → "ask"

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED_ENV_NAMES = new Set([".env.example", ".env.sample", ".env.template"]);
const FILE_TOOLS = new Set(["read_file", "view_file", "edit_file", "write_file"]);
const PATH_KEYS = [
  "Path",
  "path",
  "AbsolutePath",
  "absolutePath",
  "TargetFile",
  "targetFile",
  "filePath",
  "file_path",
];

function isSecretEnvPath(filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) return false;
  const normalized = filePath.replace(/\\/g, "/").trim().replace(/^["']|["']$/g, "");
  const base = path.posix.basename(normalized).toLowerCase();
  if (!base.startsWith(".env")) return false;
  return !ALLOWED_ENV_NAMES.has(base);
}

function isInsideRoot(targetPath, rootDir) {
  if (!targetPath || !rootDir) return false;
  const resolvedTarget = path.resolve(targetPath);
  const resolvedRoot = path.resolve(rootDir);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function isWorkspaceOrArtifactPath(filePath, payload) {
  const roots = [
    ...(Array.isArray(payload?.workspacePaths) ? payload.workspacePaths : []),
    payload?.cwd,
    payload?.artifactDirectoryPath,
  ].filter((r) => typeof r === "string" && r.trim());

  if (!roots.length) return false;
  const resolved = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(payload?.cwd || roots[0], filePath);
  return roots.some((root) => isInsideRoot(resolved, root));
}

function splitShellSegments(command) {
  return command
    .split(/(?:&&|\|\||;|\||\r?\n)/)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function tokenize(segment) {
  const tokens = [];
  const pattern = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = pattern.exec(segment)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function checkGitPush(tokens) {
  const gitIdx = tokens.findIndex((t) => path.posix.basename(t) === "git");
  if (gitIdx < 0) return null;

  let i = gitIdx + 1;
  while (i < tokens.length && tokens[i].startsWith("-")) {
    const flag = tokens[i];
    if (flag === "-C" || flag === "-c" || flag === "--git-dir" || flag === "--work-tree") {
      i += 2;
    } else {
      i += 1;
    }
  }
  if (tokens[i] !== "push") return null;

  const pushArgs = tokens.slice(i + 1);
  const positionals = [];
  let hasForce = false;
  let hasForceWithLease = false;

  for (let j = 0; j < pushArgs.length; j += 1) {
    const arg = pushArgs[j];
    if (arg === "--force" || arg === "-f") {
      hasForce = true;
    } else if (arg === "--force-with-lease" || arg.startsWith("--force-with-lease=")) {
      hasForceWithLease = true;
    } else if (arg === "-u" || arg === "--set-upstream" || arg === "--tags" || arg === "--no-verify") {
      continue;
    } else if (arg === "--repo" || arg === "-o" || arg === "--push-option") {
      j += 1;
    } else if (arg.startsWith("-")) {
      if (/^-[a-zA-Z]*f[a-zA-Z]*$/.test(arg)) hasForce = true;
    } else {
      positionals.push(arg);
    }
  }

  if (hasForce) {
    return "Cấm `git push --force` / `-f`. Chỉ được dùng `--force-with-lease` lên nhánh `story/*` của bạn sau khi rebase.";
  }

  const refspecs = positionals.slice(1);
  for (const spec of refspecs) {
    const target = spec.includes(":") ? spec.split(":").pop() : spec;
    const clean = (target ?? "").replace(/^refs\/heads\//, "");
    if (clean === "main" || clean === "master") {
      return `Cấm push trực tiếp lên nhánh \`${clean}\`. Hãy push lên nhánh \`story/*\` và mở PR.`;
    }
  }

  if (hasForceWithLease) {
    const targetsStory = refspecs.length > 0 && refspecs.every((spec) => {
      const target = spec.includes(":") ? spec.split(":").pop() : spec;
      const clean = (target ?? "").replace(/^refs\/heads\//, "");
      return clean.startsWith("story/");
    });
    if (!targetsStory) {
      return "Chỉ cho phép `git push --force-with-lease` khi ghi rõ đích là nhánh `story/*`.";
    }
  }

  return null;
}

function checkGhPrMerge(tokens) {
  const ghIdx = tokens.findIndex((t) => path.posix.basename(t) === "gh");
  if (ghIdx < 0) return null;
  if (tokens[ghIdx + 1] === "pr" && tokens[ghIdx + 2] === "merge") {
    return "Cấm tự merge PR (`gh pr merge`). Người dùng sẽ tự kiểm tra và merge PR.";
  }
  return null;
}

function checkEnvShellRead(tokens) {
  for (const token of tokens) {
    if (token.startsWith("--env-file")) continue;
    if (isSecretEnvPath(token)) {
      return `Cấm truy cập trực tiếp file bí mật \`${token}\` qua shell.`;
    }
  }
  return null;
}

export function evaluateToolCall(payload) {
  const toolName = String(payload?.toolCall?.name ?? "").toLowerCase();
  const args = payload?.toolCall?.args ?? {};

  if (FILE_TOOLS.has(toolName)) {
    const paths = PATH_KEYS.map((k) => args[k]).filter((v) => typeof v === "string" && v.trim());
    for (const filePath of paths) {
      if (isSecretEnvPath(filePath)) {
        return {
          decision: "deny",
          reason: `Cấm đọc hoặc sửa file bí mật \`${filePath}\` (chỉ dùng \`.env.example\`).`,
        };
      }
    }
    if (paths.length > 0 && paths.every((p) => isWorkspaceOrArtifactPath(p, payload))) {
      return { decision: "allow" };
    }
    return { decision: "ask", reason: "Thao tác file ngoài thư mục workspace." };
  }

  if (toolName === "run_command") {
    const command = String(args.CommandLine ?? args.commandLine ?? args.command ?? "");
    for (const segment of splitShellSegments(command)) {
      const tokens = tokenize(segment);
      if (!tokens.length) continue;
      const reason =
        checkGitPush(tokens) ||
        checkGhPrMerge(tokens) ||
        checkEnvShellRead(tokens);
      if (reason) {
        return { decision: "deny", reason };
      }
    }
    if (args.BypassSandbox === true || args.bypassSandbox === true) {
      return { decision: "ask", reason: "Lệnh chạy ngoài sandbox." };
    }
    return { decision: "allow" };
  }

  return { decision: "allow" };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const raw = fs.readFileSync(0, "utf8").trim();
  const payload = raw ? JSON.parse(raw) : {};
  const result = evaluateToolCall(payload);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
