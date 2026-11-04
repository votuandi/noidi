---
name: run-story
description: Đưa một user story của NóiĐi từ kế hoạch đến PR đã review — plan có hỏi đáp, cooking guide, implement, commit/push/PR, review chéo bằng Claude và sửa. Dùng khi người dùng gọi run-story kèm ID story, ví dụ "run-story e01-us02", hoặc "run-story next" để tự chọn story (ưu tiên story đang làm dở).
---

# run-story — Codex điều phối

Lấy ID story (hoặc `next`) và tùy chọn (`--from <pha>`, `--only <pha>`, `--auto`) từ tin nhắn của người dùng.

Playbook dùng chung nằm ở `docs/agents/` — đó là nguồn chuẩn; file này chỉ thêm phần riêng của Codex.

Luồng này là dự phòng; mặc định Claude Code điều phối. Trong sandbox: không có mạng, không có `gh`, `npm`/`npx` báo EPERM, `git` cần `-c safe.directory=*`. Lệnh cần mạng (`fetch`, `push`, `gh`) phải xin người dùng duyệt chạy ngoài sandbox.

## Cách chạy

1. Đọc `docs/agents/README.md` mục **Sáu pha**, **Phân công**, **Quy tắc tiết kiệm token**, **Quy tắc an toàn**.
2. Làm **Pha 0** theo `docs/agents/run-story/00-setup.md`.
3. Với mỗi pha, **chỉ đọc file pha đó khi bắt đầu pha** (`docs/agents/run-story/0N-*.md`) rồi làm đúng theo nó. Dừng ở các cổng duyệt và chờ người dùng trả lời.
4. Kết thúc: báo link PR, tóm tắt 3–5 dòng, việc còn lại.

## Phần riêng của Codex

| Việc | Cách làm |
| --- | --- |
| Hỏi người dùng (pha 1, các cổng duyệt) | Hỏi trong chat: danh sách đánh số, mỗi câu 2–4 lựa chọn, lựa chọn khuyến nghị đứng đầu. Tối đa 4 câu mỗi lượt. Chờ trả lời rồi mới làm tiếp |
| Quét code | `rg` có giới hạn (`rg -n -m 20 ...`), đọc đoạn cần thiết, không đọc cả thư mục |
| Viết code (pha 3) | Tự làm theo `cooking.md`, từng bước, đánh dấu `[x]`; nối báo cáo vào cuối `implement-report.md`. Xác minh bằng `node scripts/agents/verify.mjs` |
| Thiết kế UI (pha 2) | Skill `apple-design`; mâu thuẫn với `docs/context/design-system.md` thì file đó thắng. Story React/Next: nêu quy tắc cụ thể của `react-best-practices` / `composition-patterns` trong dòng **Skill** của từng bước |
| Gói mới | Cài trước khi code; sandbox chặn mạng thì xin người dùng cho phép hoặc nhờ họ chạy lệnh cài |
| Kiểm tra UI | Playwright MCP (cấu hình ở `.codex/config.toml`, xem `docs/agents/setup.md`) |
| Review (pha 5) | Dừng, nhờ người dùng chạy `/run-story <ID> --only review` trong Claude Code. Chỉ tự review theo `docs/agents/checklists/review.md` khi họ đồng ý, và ghi "tự review" |
| Sửa lỗi | Skill `systematic-debugging` khi chưa rõ nguyên nhân |
| Sửa sau review | Kiểm chứng phát hiện trước (skill `receiving-code-review`), rồi tự sửa các phát hiện blocker/major |
| Sau khi người dùng merge | `node scripts/agents/story.mjs cleanup` (cần mạng để pull: xin duyệt chạy ngoài sandbox) |
| GitHub | `gh` CLI |

## Không được

- Bỏ qua cổng duyệt plan, kể cả khi có `--auto`.
- Tự merge PR, push lên `main`, `git push --force`.
- Đọc cả `docs/plan/*` khi chỉ cần một đoạn — dùng `rg -n`.
