# Cài đặt một lần trên máy bạn

## 1. Công cụ chung

```bash
node -v            # cần Node 24 (xem .nvmrc)
uv --version       # pipeline Python; cài: winget install --id=astral-sh.uv -e, rồi uv --directory pipeline sync
gh auth login      # GitHub CLI — dùng để push, tạo PR, comment review
npm install
npx playwright install chromium   # trình duyệt cho Playwright MCP và test e2e
```

Windows: repo ép LF qua `.gitattributes`, kể cả khi `core.autocrlf=true`. Clone cũ còn file CRLF thì chạy một lần: `git rm -r --cached -q . && git reset --hard` (mất thay đổi chưa commit).

## 2. Claude Code (điều phối viên mặc định)

Mở Claude Code ở thư mục repo. Những thứ đã có sẵn trong repo:

| Thứ | Vị trí | Kiểm tra |
| --- | --- | --- |
| Lệnh `/run-story` | `.claude/skills/run-story/SKILL.md` | Gõ `/` thấy `run-story` |
| Subagent `story-reviewer`, `ui-verifier`, `story-implementer` | `.claude/agents/` | Lệnh `/agents` |
| Playwright MCP | `.mcp.json` | Lần đầu Claude Code hỏi cho phép server `playwright` → đồng ý; `/mcp` thấy `playwright` đã kết nối |
| Quyền cho lệnh thường dùng, chặn push `main`/`--force`/merge | `.claude/settings.json` | — |
| Hướng dẫn dự án | `CLAUDE.md` (nạp `AGENTS.md`) | — |

Skill `apple-design` có sẵn trong repo. Skill nên cài thêm (tùy chọn; playbook vẫn chạy được nếu thiếu vì đã có checklist riêng): `engineering:architecture`, `engineering:testing-strategy`. Cài qua lệnh `/plugin` của Claude Code và tìm theo từ khóa — tên gói có thể khác theo phiên bản.

Lệnh `claude` trong extension VS Code không nằm trong PATH. `scripts/agents/claude-review.sh` tự tìm trong thư mục extension; dùng bản cài khác thì đặt `CLAUDE_BIN`.

## 3. Codex (người viết code mặc định)

```bash
npm install -g @openai/codex
codex login
codex exec --help     # cần có -s/--sandbox, -o/--output-last-message và lệnh con resume
```

- Skill `run-story` và `apple-design` của Codex nằm ở `.agents/skills/`, Codex tự nhận khi mở repo. Gọi bằng cách nhắc tên skill, ví dụ `$run-story e01-us02`, hoặc chọn trong danh sách skill.
- Codex đọc `AGENTS.md` ở gốc repo.
- Playwright MCP cho Codex nằm ở `.codex/config.toml` của repo. Codex chỉ nạp file này khi thư mục đã được tin cậy: mở `codex` ở repo một lần và chọn tin cậy. `default_tools_approval_mode = "approve"` là bắt buộc, vì `codex exec` không hỏi được người dùng.
- Tiết kiệm token cho phần viết code theo spec: có thể đặt `model_reasoning_effort = "medium"` trong `~/.codex/config.toml`.
- Sandbox `workspace-write` trên Windows chạy dưới user `CodexSandboxOffline`: không có mạng, `gh` mất đăng nhập, `npm`/`npx` báo EPERM, `git` báo dubious ownership. Vì vậy gói npm mới do Claude Code cài trước, và lệnh xác minh là `node scripts/agents/verify.mjs`, gọi thẳng bằng `node`.
- Đặt repo ngoài `C:\Users\<bạn>\` (ví dụ ổ `D:`): user sandbox không được `lstat` thư mục đó, nên trong sandbox mọi lệnh `node` chạy script từ đường dẫn bên dưới nó đều lỗi `EPERM`.
- Quyền của Codex nằm ngoài repo. Muốn chặn cứng khi chạy ngoài sandbox, thêm vào `~/.codex/rules/default.rules`:

  ```text
  prefix_rule(pattern=["git", "push", "origin", "main"], decision="forbidden")
  prefix_rule(pattern=["gh", "pr", "merge"], decision="forbidden")
  ```

## 3b. Google Antigravity (CLI / App 2.0 / IDE)

Mở repo trong Antigravity 2.0, IDE hoặc `agy` CLI. Những thứ đã được đóng gói sẵn qua workspace plugin `.agents/plugins/noidi/`:

| Thứ | Vị trí | Ghi chú |
| --- | --- | --- |
| Skill điều phối `run-story-agy` | `.agents/plugins/noidi/skills/run-story-agy/SKILL.md` | Dùng `ask_question`, `update_steps`, subagent (`story-implementer`, `ui-verifier`, `story-reviewer`), và `run_workflow` |
| Skill `web-design-guidelines` | `.agents/plugins/noidi/skills/web-design-guidelines/` | Đồng bộ tự động từ `docs/agents/skills/` qua `sync-skills.mjs` |
| Playwright MCP | `.agents/plugins/noidi/mcp_config.json` | Chạy `@playwright/mcp@0.0.84` cho pha kiểm tra UI |
| Hàng rào an toàn (`PreToolUse`) | `.agents/plugins/noidi/hooks.json` + `scripts/safety-guard.mjs` | Chặn cứng `git push --force`/`-f`, push lên `main`, `gh pr merge`, và đọc/sửa file bí mật `.env*` |
| Hướng dẫn dự án + skill dùng chung | `AGENTS.md`, `.agents/skills/` | Antigravity tự động phát hiện khi mở workspace |

Khuyến nghị cấu hình thêm ở **Project Settings** trong Antigravity 2.0 / CLI:

- **Sandbox Mode:** giữ **bật** để `verify.mjs`, `vitest`, `eslint`, `tsc`, `next build` tự chạy không cần hỏi.
- **Command Allowlist:** thêm các prefix an toàn (`node scripts/agents/story.mjs`, `node scripts/agents/verify.mjs`, `git status`, `git diff`, `git log`, `git add`, `git commit`, `git switch`).
- **Chế độ tự động:** sau khi duyệt `plan.md`, bật `/goal` kèm yêu cầu chạy `run-story-agy <ID> --auto` để đi trọn Pha 2 → 5 đến PR `approved`. Với các story độc lập cùng sprint (không sửa chung DB migration), có thể chạy song song qua nhiều conversation trong Antigravity 2.0 hoặc `/teamwork` với `workspace: "share"`.

## 4. PostgreSQL local (từ story E00-US03)

- Docker (Docker Desktop hoặc Docker Engine). `npm run db:start` dựng Postgres 17 + pgTAP (cổng 55432) và Mailpit (SMTP 55025, web http://127.0.0.1:55080) theo `compose.yaml`; `npm run db:reset` áp migration và seed.
- Xem dữ liệu: `docker compose exec db psql -U noidi noidi` hoặc client Postgres bất kỳ. Không trỏ agent/MCP vào DB production; nếu cần cho agent xem schema staging, dùng một role chỉ đọc.
- Chuyển dữ liệu từ Supabase cũ (một lần, máy còn chạy `supabase start`): `npm run db:import-supabase -- --replace` (ADR 0003).

## 5. Thử nhanh

```bash
node scripts/agents/story.mjs next                 # story nên làm tiếp
node scripts/agents/story.mjs resolve e00-us01     # xem nhánh, pha gợi ý
node scripts/agents/verify.mjs                     # lint, types, test, schema, seed, pipeline, build
node scripts/agents/verify.mjs db                  # pgTAP + kiểu DB (cần npm run db:start)
scripts/agents/codex-implement.sh                  # in cách dùng
```

Rồi trong Claude Code: `/run-story e00-us01`.
