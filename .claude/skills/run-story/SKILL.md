---
name: run-story
description: Đưa một user story của NóiĐi từ kế hoạch đến PR đã review — plan có hỏi đáp, cooking guide, implement (giao Codex), commit/push/PR, review chéo và sửa. Chỉ chạy khi người dùng gõ /run-story <ID> hoặc /run-story next.
argument-hint: <story-id | next> [--from plan|cook|implement|pr|review] [--only <pha>] [--auto]
disable-model-invocation: true
allowed-tools: Bash(node scripts/agents/story.mjs:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git fetch:*), Bash(git switch:*), Read, Grep, Glob
---

# /run-story — Claude Code điều phối

Tham số: `$ARGUMENTS` — ID story, hoặc `next` để tự chọn (ưu tiên story đang làm dở).

Bạn là **điều phối viên**. Playbook dùng chung nằm ở `docs/agents/` — đó là nguồn chuẩn; file này chỉ thêm phần riêng của Claude Code.

## Cách chạy

1. Đọc `docs/agents/README.md` mục **Sáu pha**, **Phân công**, **Quy tắc tiết kiệm token**, **Quy tắc an toàn**.
2. Làm **Pha 0** theo `docs/agents/run-story/00-setup.md`.
3. Tạo task list với các pha sẽ chạy nếu phiên có tool đó; cập nhật khi xong từng pha.
4. Với mỗi pha, **chỉ đọc file pha đó khi bắt đầu pha** (`docs/agents/run-story/0N-*.md`) rồi làm đúng theo nó. Dừng ở các cổng duyệt.
5. Kết thúc: báo link PR, tóm tắt 3–5 dòng, việc còn lại.

## Phần riêng của Claude Code

| Việc | Cách làm |
| --- | --- |
| `next` | `node scripts/agents/story.mjs resolve next`; `picked.merged_local` có nhánh → `node scripts/agents/story.mjs cleanup` trước; `picked.kind` là `new` hoặc `choose` → hỏi bằng `AskUserQuestion` (nêu kèm story bị chặn đáng chú ý trong `picked.blocked`), `resume` → chạy luôn |
| Hỏi bạn (pha 1, các cổng duyệt) | Tool `AskUserQuestion`: tối đa 4 câu/lần, lựa chọn khuyến nghị đứng đầu kèm "(khuyến nghị)" |
| Quét code (pha 1–2) | Biết file cần đọc / repo nhỏ → Grep, Read trực tiếp (rẻ nhất). Chỉ dùng subagent `Explore` (độ rộng "medium") khi phải quét rộng; yêu cầu trả về đường dẫn + tóm tắt |
| Thiết kế UI (pha 2) | Skill `apple-design`; mọi giá trị nằm trong `docs/context/design-system.md`, mâu thuẫn thì file này thắng. Story React/Next: nêu quy tắc cụ thể của `react-best-practices` / `composition-patterns` trong dòng **Skill** của từng bước |
| Viết code (pha 3) | `scripts/agents/codex-implement.sh <ID>` chạy nền (Bash `run_in_background`), chờ xong rồi đọc khối cuối `implement-report.md`. Mã thoát 3 → subagent `story-implementer`; mã 4 → xử lý theo bảng ở `03-implement.md` |
| Sửa lỗi lớn sau xác minh | `scripts/agents/codex-implement.sh <ID> --fix docs/work/<ID>/verify.log`; lỗi nhỏ tự sửa, dùng skill `systematic-debugging` khi chưa rõ nguyên nhân |
| Kiểm tra UI (pha 3) | Subagent `ui-verifier` (Playwright MCP + skill `web-design-guidelines`) với route + UI spec từ `cooking.md` |
| Review (pha 5) | Subagent `story-reviewer` — ngữ cảnh sạch, chỉ đọc diff (bỏ file sinh tự động) + AC + `cooking.md`. Vòng 1 model mặc định (opus). Vòng 2+: gọi **subagent mới** (không dùng SendMessage để resume reviewer cũ) với `model: "sonnet"`, chỉ đưa mốc SHA + bảng phát hiện cũ; dùng opus nếu bản sửa đụng bảo mật |
| Sửa sau review | Kiểm chứng phát hiện trước (skill `receiving-code-review`); lỗi nhỏ tự sửa; lỗi lớn `scripts/agents/codex-implement.sh <ID> --review` |
| Sau khi bạn merge | `node scripts/agents/story.mjs cleanup` |
| GitHub | `gh` CLI, không dùng MCP GitHub (rẻ token hơn) |

## Không được

- Bỏ qua cổng duyệt plan, kể cả khi có `--auto`.
- Tự merge PR, push lên `main`, `git push --force`.
- Đọc cả `docs/plan/*` khi chỉ cần một đoạn — dùng `grep -n`.
