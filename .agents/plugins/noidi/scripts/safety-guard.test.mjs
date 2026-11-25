import assert from "node:assert/strict";
import test from "node:test";
import { evaluateToolCall } from "./safety-guard.mjs";

const WS = "/repo";
const cmd = (CommandLine, extra = {}) =>
  evaluateToolCall({
    workspacePaths: [WS],
    cwd: WS,
    toolCall: { name: "run_command", args: { CommandLine, ...extra } },
  });
const file = (name, Path) =>
  evaluateToolCall({
    workspacePaths: [WS],
    cwd: WS,
    toolCall: { name, args: { Path } },
  });

test("blocks force push and push to main", () => {
  assert.equal(cmd("git push --force origin story/e03-us05").decision, "deny");
  assert.equal(cmd("git push -f origin story/e03-us05").decision, "deny");
  assert.equal(cmd("git push -uf origin story/e03-us05").decision, "deny");
  assert.equal(cmd("git push origin main").decision, "deny");
  assert.equal(cmd("git push origin HEAD:main").decision, "deny");
  assert.equal(cmd("git push origin story/e03-us05:refs/heads/main").decision, "deny");
  assert.equal(cmd("git push --force-with-lease origin main").decision, "deny");
  assert.equal(cmd("git push --force-with-lease").decision, "deny");
  assert.equal(cmd("git status && git push --force origin story/x").decision, "deny");
});

test("allows sandboxed commands and asks for unsandboxed safe commands (PascalCase & camelCase)", () => {
  assert.equal(cmd("git status -sb").decision, "allow");
  assert.equal(cmd("git push -u origin story/e03-us05-cham-tu").decision, "allow");
  assert.equal(cmd("git push --force-with-lease origin story/e03-us05-cham-tu").decision, "allow");
  assert.equal(cmd("git push -u origin story/e03-us05-cham-tu", { BypassSandbox: true }).decision, "ask");
  assert.equal(
    evaluateToolCall({
      workspacePaths: [WS],
      cwd: WS,
      toolCall: { name: "run_command", args: { commandLine: "git fetch origin", bypassSandbox: true } },
    }).decision,
    "ask",
  );
});

test("blocks gh pr merge and allows other gh pr commands", () => {
  assert.equal(cmd("gh pr merge 25").decision, "deny");
  assert.equal(cmd("echo ok; gh pr merge --squash 25").decision, "deny");
  assert.equal(cmd("gh pr create --draft --base main --head story/e03-us05").decision, "allow");
  assert.equal(cmd("gh pr ready story/e03-us05").decision, "allow");
  assert.equal(cmd("gh pr view 25 --json state").decision, "allow");
});

test("blocks secret .env files, allows workspace files, asks for non-workspace files", () => {
  assert.equal(file("read_file", "/repo/.env").decision, "deny");
  assert.equal(file("read_file", "/repo/.env.local").decision, "deny");
  assert.equal(file("edit_file", "/repo/.env.production").decision, "deny");
  assert.equal(file("write_file", ".env.staging").decision, "deny");
  assert.equal(cmd("cat .env.local").decision, "deny");

  assert.equal(file("read_file", "/repo/.env.example").decision, "allow");
  assert.equal(file("edit_file", "/repo/.env.example").decision, "allow");
  assert.equal(file("read_file", "/etc/hosts").decision, "ask");
  assert.equal(cmd("node --env-file-if-exists=.env.local db/scripts/migrate.mjs").decision, "allow");
});
