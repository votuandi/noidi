# Cài đặt một lần trên máy bạn

## 1. Công cụ chung

```bash
node -v            # cần Node 22 trở lên
gh auth login      # GitHub CLI — dùng để push, tạo PR, comment review
npm install
npx playwright install chromium   # trình duyệt cho Playwright MCP và test e2e
```

## 2. Claude Code (điều phối viên mặc định)

Mở Claude Code ở thư mục repo. Những thứ đã có sẵn trong repo:

| Thứ | Vị trí | Kiểm tra |
| --- | --- | --- |
| Lệnh `/run-story` | `.claude/skills/run-story/SKILL.md` | Gõ `/` thấy `run-story` |
| Subagent `story-reviewer`, `ui-verifier`, `story-implementer` | `.claude/agents/` | Lệnh `/agents` |
| Playwright MCP | `.mcp.json` | Lần đầu Claude Code hỏi cho phép server `playwright` → đồng ý; `/mcp` thấy `playwright` đã kết nối |
| Quyền cho lệnh thường dùng, chặn push `main`/`--force`/merge | `.claude/settings.json` | — |
| Hướng dẫn dự án | `CLAUDE.md` (nạp `AGENTS.md`) | — |

Skill nên cài thêm (tùy chọn; playbook vẫn chạy được nếu thiếu vì đã có checklist riêng): một skill thiết kế giao diện (ví dụ `frontend-design`), một skill review code, một skill kiểm thử web app. Cài qua lệnh `/plugin` của Claude Code và tìm theo từ khóa — tên gói có thể khác theo phiên bản.

## 3. Codex (người viết code mặc định)

```bash
npm install -g @openai/codex
codex login
codex exec --help     # cần có cờ --full-auto và -o/--output-last-message
```

- Skill `run-story` của Codex nằm ở `.agents/skills/run-story/SKILL.md`, Codex tự nhận khi mở repo. Gọi bằng cách nhắc tên skill, ví dụ `$run-story e01-us02`, hoặc chọn trong danh sách skill.
- Codex đọc `AGENTS.md` ở gốc repo.
- Playwright MCP cho Codex: thêm vào `~/.codex/config.toml`:

  ```toml
  [mcp_servers.playwright]
  command = "npx"
  args = ["@playwright/mcp@latest"]
  ```

- Tiết kiệm token cho phần viết code theo spec: có thể đặt `model_reasoning_effort = "medium"` trong `~/.codex/config.toml`.
- Sandbox `--full-auto` hạn chế mạng: gói npm mới do Claude Code cài trước khi giao việc (đã ghi trong playbook).

## 4. Supabase (từ story E00-US03, tùy chọn)

- Supabase CLI để chạy DB local và migration.
- Nếu muốn agent xem schema trực tiếp: dùng Supabase MCP **chỉ ở chế độ read-only và chỉ với project staging**. Xem cờ chính xác trong README của gói `@supabase/mcp-server-supabase` trước khi thêm. Không bao giờ trỏ MCP vào project production.

## 5. Thử nhanh

```bash
node scripts/agents/story.mjs next                 # story nên làm tiếp
node scripts/agents/story.mjs resolve e00-us01     # xem nhánh, pha gợi ý
scripts/agents/codex-implement.sh                  # in cách dùng
```

Rồi trong Claude Code: `/run-story e00-us01`.
