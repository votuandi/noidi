# Skill dùng chung cho Claude Code và Codex

Đây là **nguồn chuẩn** của các skill mà cả hai agent dùng. Danh sách nằm trong [`skills.json`](skills.json), gồm cả đích cài và việc dùng skill ở đâu. Không sửa trực tiếp bản sao trong `.claude/skills/` hay `.agents/skills/`.

```bash
node scripts/agents/sync-skills.mjs           # chép nguồn sang .claude/skills/ (Claude Code) và .agents/skills/ (Codex)
node scripts/agents/sync-skills.mjs --check   # kiểm tra khớp; nằm trong npm run check
```

`run-story` là skill riêng của từng agent (mỗi bên một bước điều phối khác nhau), nằm ở `.claude/skills/run-story/` và `.agents/skills/run-story/`, không đồng bộ.

## Khi nào dùng

| Skill | Ai | Dùng ở đâu |
| --- | --- | --- |
| `apple-design` | Claude, Codex | Pha 2 story có UI. Mâu thuẫn với `docs/context/design-system.md` thì design system thắng |
| `receiving-code-review` | Claude, Codex | Pha 5b: kiểm chứng từng phát hiện review trước khi sửa; phản biện khi reviewer sai. Codex: chế độ `--review` |
| `systematic-debugging` | Claude, Codex | Test fail hoặc lỗi chưa rõ nguyên nhân: tìm nguyên nhân gốc trước khi sửa. Codex: chế độ `--fix` |
| `react-best-practices` | Claude, Codex | Story React/Next (từ E02). Cooking ghi tên quy tắc cần áp dụng (ví dụ `async-parallel`, `bundle-dynamic-imports`); người đọc chỉ mở `SKILL.md` và `rules/<quy tắc>.md` đó. Tài liệu trong `node_modules/next/dist/docs/` thắng khi mâu thuẫn (skill viết trước Next 16.4) |
| `composition-patterns` | Claude, Codex | Khi dựng component dùng chung (`src/components/ui/`, trình phát). Chỉ mở quy tắc cần |
| `web-design-guidelines` | Claude | `ui-verifier` và `story-reviewer` ở story có giao diện. Tải quy tắc qua mạng nên không cài cho Codex (sandbox không có mạng) |

Codex chỉ tự mở skill khi prompt hoặc `cooking.md` nêu tên — `scripts/agents/codex-implement.sh` dặn Codex đọc skill được cooking nêu, không tự khám phá thêm.

### Plugin đi kèm của Codex

Codex còn thấy skill của plugin cài theo máy (`documents`, `pdf`, `spreadsheets`, `presentations`, `visualize`, `browser`, `imagegen`…), ngoài skill của repo. Đã thử (codex-cli 0.166.0): ghi đè cho từng lần gọi bằng `codex exec -c 'plugins."<tên>".enabled=false'` **không** ẩn được chúng. Muốn tắt hẳn phải sửa `~/.codex/config.toml` (`[plugins."<tên>"] enabled = false`), và việc đó ảnh hưởng mọi dự án trên máy — repo không làm thay bạn. Chi phí hiện nhỏ, chỉ là mô tả skill (một lượt hỏi đáp ngắn ~3,8k token), và prompt implement đã dặn Codex không tự mở skill ngoài danh sách của cooking.

## Chưa cài, xem lại sau

| Skill | Khi nào |
| --- | --- |
| `deploy-to-vercel` (vercel-labs) | E08-US01, nếu cần hỗ trợ cấu hình lần đầu; Git integration là cách chính |
| `vercel-optimize` (vercel-labs) | Sau E08-US02, khi production có số liệu |
| `using-git-worktrees` (superpowers) | Khi chạy song song hai story |

Không cài vì trùng hoặc trái playbook: `brainstorming`, `writing-plans`, `executing-plans`, `subagent-driven-development`, `requesting-code-review`, `finishing-a-development-branch`, `using-superpowers`, `test-driven-development`, `dispatching-parallel-agents` (superpowers); `vercel-cli-with-tokens` (trái AC E08-US01: không có token Vercel), `react-view-transitions` (repo dùng `motion`), `writing-guidelines` (văn phong tiếng Anh), `react-native-skills`.

## Thêm hoặc cập nhật skill bên thứ ba

1. Chép thư mục skill vào `docs/agents/skills/<tên>/` từ một commit cụ thể; với skill MIT, giữ file `LICENSE` nếu upstream có.
2. Thêm mục vào `skills.json`: `targets`, `use`, `source` (link kèm SHA commit), `license`, `omitted` nếu bỏ file.
3. Chạy `node scripts/agents/sync-skills.mjs`, commit cả nguồn và hai bản sao.

## Ghi công bên thứ ba

| Skill | Nguồn | Giấy phép |
| --- | --- | --- |
| `receiving-code-review`, `systematic-debugging` | [obra/superpowers](https://github.com/obra/superpowers) @ `22f0b46` | MIT, © 2025 Jesse Vincent (file `LICENSE` trong từng thư mục) |
| `react-best-practices`, `composition-patterns`, `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) @ `1a2c79d` | MIT (khai báo trong README của repo và frontmatter skill), Vercel |

Đã bỏ `AGENTS.md` (bản gộp toàn bộ `rules/`, ~108 KB) khỏi `react-best-practices` và `composition-patterns` để agent không nạp nhầm cả bộ quy tắc; `SKILL.md` vẫn nhắc tới file này — bỏ qua dòng đó, đọc `rules/` thay thế. `systematic-debugging` nhắc tới `superpowers:test-driven-development` và `superpowers:verification-before-completion`, không cài trong repo: thay bằng bước xác minh `node scripts/agents/verify.mjs` của playbook.
