@AGENTS.md

## Riêng cho Claude Code

- Làm một story: `/run-story <ID>` (ví dụ `/run-story e01-us02`), hoặc `/run-story next` để tự chọn. Playbook: `docs/agents/`.
- Claude Code là điều phối viên mặc định: plan, cooking guide, kiểm tra UI, review. Viết code của story giao Codex qua `scripts/agents/codex-implement.sh`.
- Subagent của repo: `story-reviewer` (review chéo), `ui-verifier` (Playwright MCP), `story-implementer` (dự phòng khi không có Codex).
- Quét code bằng subagent `Explore`; hỏi người dùng bằng `AskUserQuestion`.
- Không đọc cả `docs/plan/*` — tra bằng `grep -n` hoặc `node scripts/agents/story.mjs resolve <ID>`.
