---
name: run-story-agy
description: >-
  Đưa một user story của NóiĐi từ kế hoạch đến Pull Request đã review bằng Google Antigravity
  — plan có hỏi đáp (ask_question), cooking guide, subagent implementer ngữ cảnh sạch,
  kiểm tra UI bằng Playwright MCP, commit/push/PR và vòng review + sửa tự động (subagent/run_workflow).
  Ưu tiên dùng skill này thay cho bản Codex (.agents/skills/run-story) khi đang chạy trên Google Antigravity.
---

# run-story — Google Antigravity điều phối

Lấy ID story (hoặc `next`) và tùy chọn (`--from <pha>`, `--only <pha>`, `--auto`, `--cross-review`) từ yêu cầu của người dùng.

Playbook chuẩn dùng chung nằm ở `docs/agents/` — đó là nguồn sự thật duy nhất; file này ánh xạ các pha sang công cụ gốc của Google Antigravity.

## Cách chạy

1. Đọc `docs/agents/README.md` mục **Sáu pha**, **Quy tắc tiết kiệm token**, **Quy tắc an toàn**.
2. Làm **Pha 0** theo `docs/agents/run-story/00-setup.md` và tạo danh sách bước bằng `update_steps` cho các pha sẽ chạy.
3. Với mỗi pha, **chỉ đọc file pha đó khi bắt đầu pha** (`docs/agents/run-story/0N-*.md`) rồi làm đúng theo nó. Cập nhật `update_steps` mỗi khi chuyển pha.
4. Dừng ở các cổng duyệt và chờ người dùng trả lời (dùng `ask_question`).
5. Kết thúc: báo link PR, tóm tắt 3–5 dòng, việc còn lại.

## Ánh xạ công cụ Antigravity

| Việc | Cách làm trong Antigravity |
| --- | --- |
| `next` | `node scripts/agents/story.mjs resolve next`. Nếu `picked.merged_local` không rỗng → chạy `node scripts/agents/story.mjs cleanup` trước. `picked.kind` là `new` hoặc `choose` → hỏi xác nhận bằng `ask_question` (nêu kèm 1–3 story bị chặn trong `picked.blocked`); `resume` → chạy luôn |
| Hỏi người dùng (Pha 0, 1, cổng duyệt) | Dùng tool `ask_question`: tối đa 4 câu mỗi lượt, lựa chọn khuyến nghị đặt đầu tiên với tiền tố `(Recommended)` |
| Theo dõi tiến độ | Dùng `update_steps` ngay từ Pha 0 và cập nhật song song với tool call đầu tiên của mỗi pha mới |
| Quét code (Pha 1–2) | Biết file cần đọc → `read_file` / `run_command` (`rg -n -m 20`) song song trong cùng lượt. Cần khảo sát rộng nhiều thư mục → gọi `invoke_subagent(TypeName="research", ...)` chỉ nhận đường dẫn + tóm tắt |
| Thiết kế UI (Pha 2) | Đọc skill `apple-design`; mọi giá trị token/font/màu tuân theo `docs/context/design-system.md` (mâu thuẫn thì `design-system.md` thắng). Story React/Next: nêu rõ tên quy tắc của `react-best-practices` / `composition-patterns` trong dòng **Skill** của từng bước |
| Viết code (Pha 3) | Khai báo `define_subagent(Name="story-implementer", EnableWriteTools=true, ...)` và gọi `invoke_subagent` với đầu vào **duy nhất** là `docs/work/<ID>/cooking.md` + các file nó nêu (mẫu prompt xem `.claude/agents/story-implementer.md`). Implementer làm từng bước, đánh `[x]`, nối báo cáo vào `docs/work/<ID>/implement-report.md`, không commit/push |
| Xác minh (Pha 3c) | Chạy `node scripts/agents/verify.mjs > docs/work/<ID>/verify.log 2>&1` trong sandbox. Story đụng DB/e2e → chạy riêng `node scripts/agents/verify.mjs db` / `e2e` (cần Docker: `BypassSandbox: true` chỉ cho lệnh cần Docker/mạng). Lỗi nhỏ (≤ ~30 dòng) tự sửa; lỗi lớn gọi tiếp subagent `story-implementer` qua `send_message` kèm đường dẫn `verify.log` (tối đa 2 vòng, dùng `systematic-debugging`) |
| Kiểm tra UI (Pha 3b) | Khai báo `define_subagent(Name="ui-verifier", EnableMCPTools=true, EnableWriteTools=true, ...)` dùng Playwright MCP (đã cấu hình trong plugin `noidi`) + skill `web-design-guidelines`, chụp 375 / 768 / 1280 px vào `docs/work/<ID>/screens/`, đọc lỗi console, ghi mục `## Kiểm tra UI` vào `implement-report.md` |
| Commit / Push / PR (Pha 4) | `git` và `gh` CLI. Chỉ bật `BypassSandbox: true` cho từng lệnh thực sự cần ghi `.git` hoặc cần mạng (`git fetch`, `git commit`, `git push`, `gh pr ...`). Không gộp chuỗi lệnh unsandboxed với bước build/test |
| Review (Pha 5) | Mặc định: gọi `define_subagent(Name="story-reviewer", EnableWriteTools=false, EnableMCPTools=true, ...)` ngữ cảnh sạch (xem mẫu `.claude/agents/story-reviewer.md`) — chỉ đọc AC, `cooking.md`, `implement-report.md`, `git diff origin/main...HEAD` (bỏ file sinh tự động) và `docs/agents/checklists/review.md`. Vòng 2+: gọi **subagent mới** (không `send_message` reviewer cũ), chỉ đưa `git diff <SHA>..HEAD` + bảng phát hiện cũ. Với story lớn hoặc cần tự động vòng Review → Fix (tối đa 2 vòng), dùng `run_workflow` (đọc skill `run-workflow` trước). Nếu người dùng truyền `--cross-review`: dừng sau Pha 4 để chạy `/run-story <ID> --only review` trong Claude Code |
| Sửa sau review (Pha 5b) | Kiểm chứng từng phát hiện bằng skill `receiving-code-review` trước khi sửa; lỗi nhỏ tự sửa, lỗi lớn giao `story-implementer` |
| Chạy song song nhiều story | Khi người dùng yêu cầu làm nhiều story độc lập cùng sprint (không đụng chung DB migration), tách mỗi story ra một `invoke_subagent(..., Workspace="share")` hoặc một conversation riêng trong Antigravity 2.0 với nhánh `story/*` riêng |
| Sau khi người dùng merge | Chạy `node scripts/agents/story.mjs cleanup` |

## Quy tắc bắt buộc (cũng được chặn cứng bởi `hooks.json`)

- Không bao giờ bỏ qua cổng duyệt `plan.md` (Pha 1), kể cả khi có `--auto`.
- Không tự merge PR (`gh pr merge`), không push thẳng `main`, không `git push --force` / `-f` (chỉ `--force-with-lease` lên nhánh `story/*` sau khi rebase).
- Không đọc hoặc sửa `.env`, `.env.local`, `.env.production` (biến mới chỉ ghi mẫu vào `.env.example`).
- Không đọc toàn bộ `docs/plan/*` khi chỉ cần một đoạn — dùng `rg -n`.
