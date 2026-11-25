# Playbook agent: `/run-story`

Một lệnh đưa một user story từ kế hoạch đến Pull Request đã review:

```
/run-story e01-us02            # Claude Code
$run-story e01-us02            # Codex, chỉ dự phòng khi không có Claude Code
run-story-agy e01-us02         # Google Antigravity (plugin .agents/plugins/noidi/)
```

ID nhận mọi cách viết: `e01-us02`, `E01-US02`, `US-102`, `102`. Danh sách story: [`docs/plan/04-epics.md`](../plan/04-epics.md).

Không nhớ đang làm tới đâu? Dùng **`/run-story next`** (Codex: `$run-story next`):

1. Có story đang làm dở trên nhánh `story/*` chưa merge → làm tiếp story đó, đúng pha đang dừng (ưu tiên nhánh bạn đang đứng; nhiều story dở → hỏi bạn chọn).
2. Không có → đề xuất story `todo` đầu tiên theo sprint có mọi phụ thuộc đã xong trên `main`, kèm 2 lựa chọn thay thế, hỏi bạn xác nhận.
3. Nhắc các PR đã review xong nhưng chưa merge, vì chúng chặn story phụ thuộc.

Chỉ muốn xem mà không chạy: `git fetch origin --prune && node scripts/agents/story.mjs next`. Trạng thái phụ thuộc đọc từ `origin/main`, nên không cần `git pull` nhưng cần `fetch`.

## Sáu pha

| Pha | Việc | Đầu ra (trong `docs/work/<ID>/`) | Cổng dừng |
| --- | --- | --- | --- |
| 0 · Chuẩn bị | Chuẩn hóa ID, kiểm tra phụ thuộc, tạo/chuyển nhánh `story/<id>-<slug>` | — | Hỏi bạn nếu phụ thuộc chưa xong |
| 1 · Plan | Đọc story + code liên quan, **hỏi bạn đến khi rõ**, viết kế hoạch | `plan.md` | **Bạn duyệt plan** |
| 2 · Cooking | Biến plan thành danh sách việc cụ thể: file, bảng DB, API, UI (màu, bố cục, px), test | `cooking.md` | Bạn duyệt (bỏ qua bằng `--auto`) |
| 3 · Implement | Code đúng theo `cooking.md`, chạy lint/type/test/build, kiểm tra UI bằng Playwright | code + `implement-report.md` | Tự sửa tối đa 2 vòng |
| 4 · PR | Commit, push nhánh story, tạo PR nháp | PR nháp trên GitHub | — |
| 5 · Review | Review chéo (agent khác với agent đã code), sửa, push, cập nhật PR; đạt thì bỏ nháp | `review.md` | Tối đa 2 vòng; **không tự merge** |

Chi tiết từng pha: [`run-story/`](run-story/). Mẫu file: [`templates/`](templates/). Checklist: [`checklists/`](checklists/).

Chạy lại cùng ID sẽ **tiếp tục từ pha dang dở** (trạng thái lưu trong `docs/work/<ID>/` và frontmatter của story). Có thể ép pha: `/run-story e01-us02 --from review`, hoặc chỉ chạy một pha: `--only plan`.

## Phân công Claude Code và Codex

Nguyên tắc: **agent mạnh về suy luận làm phần cần hiểu và quyết định; agent còn lại viết phần lớn code theo spec rõ ràng; người review không phải người viết code.** Hai agent dùng hai hạn mức riêng, nên chia việc vừa nhanh vừa tiết kiệm token.

| Pha | **Claude Code điều phối** (mặc định) | Codex điều phối (dự phòng) |
| --- | --- | --- |
| 0 Chuẩn bị | Claude Code (script `story.mjs`) | Codex (script `story.mjs`) |
| 1 Plan + hỏi đáp | Claude Code | Codex |
| 2 Cooking | Claude Code (+ skill `apple-design` cho UI) | Codex |
| 3 Implement | **Codex** qua `scripts/agents/codex-implement.sh` | Codex |
| 3b Kiểm tra UI | Claude Code, subagent `ui-verifier` + Playwright MCP | Codex + Playwright MCP |
| 4 PR | Claude Code (`git`, `gh`) | Codex (`git`, `gh`) |
| 5 Review | Claude Code, subagent `story-reviewer` (ngữ cảnh sạch) | **Claude Code**: bạn chạy `/run-story <ID> --only review` |
| 5b Sửa sau review | Lỗi nhỏ: Claude Code sửa luôn · Lỗi lớn: giao lại Codex | Codex |

Vì sao Claude Code điều phối: pha 1–2 cần hỏi đáp với bạn và hiểu toàn bộ ngữ cảnh — nơi một lần suy nghĩ kỹ tiết kiệm nhiều lần sửa. Pha 3 là phần tốn token nhất; Codex làm theo `cooking.md` tự đủ nên không cần khám phá lại repo. Pha 5 do Claude làm để có cặp mắt khác với người viết code.

Ranh giới khi Codex không chạy được một phần việc (sandbox không có Docker, không có mạng): điều phối viên **chỉ** làm phần cần Docker/mạng hoặc cần quyết định bảo mật (migration, policy, dữ liệu mẫu cần công cụ ngoài) và ghi vào mục **Đã chuẩn bị** của `cooking.md`; phần viết code thuần vẫn giao Codex. Bước xác minh cần Docker do điều phối viên chạy; lỗi lớn giao lại Codex bằng `--fix`.

Vì sao Codex chỉ là dự phòng: trong sandbox trên Windows, Codex không có mạng, không dùng được `gh`, và `git` phải kèm `-c safe.directory=*`, nên pha 0, 4, 5 không tự chạy trọn được. Trong phiên tương tác, các lệnh đó cần bạn duyệt chạy ngoài sandbox.

Không có Codex trên máy, hoặc Codex lỗi do hạn mức/đăng nhập: pha 3 do một subagent của Claude Code làm, chỉ nhận `cooking.md` làm đầu vào.

**Google Antigravity điều phối** (`.agents/plugins/noidi/`): dùng skill `run-story-agy` (ánh xạ 6 pha sang `ask_question`, `update_steps`, subagent `story-implementer` / `ui-verifier` / `story-reviewer` ngữ cảnh sạch, `run_workflow` cho vòng review/sửa, Playwright MCP qua `mcp_config.json`, và chặn cứng lệnh nguy hiểm qua `hooks.json`). Muốn review chéo khác họ model thì truyền `--cross-review` để dừng sau Pha 4 và chạy `/run-story <ID> --only review` trong Claude Code.

## Bàn giao giữa các agent

Hai agent không dùng chung phiên: mọi ngữ cảnh đi qua file trong `docs/work/<ID>/`, mỗi lần khởi động lạnh là có chủ đích.

| Thứ | Ở đâu | Ghi chú |
| --- | --- | --- |
| Trạng thái pha | Frontmatter của story, `plan.md`, `cooking.md`, `review.md` | Commit ngay từ đầu pha 1 để đổi agent, đổi máy vẫn tiếp tục được |
| Link PR | `pr:` trong frontmatter `cooking.md` | Cho biết pha 4 đã xong |
| Báo cáo implement | `implement-report.md`, chỉ nối thêm vào cuối | Khối cuối là lần chạy mới nhất; Kiểm tra UI không bị đè |
| Phiên Codex | `codex-session` (gitignore), lịch sử ở `codex-sessions.log` | `--fix` và `--review` tiếp tục phiên này (giữ ngữ cảnh, không đọc lại file). Lần implement mặc định mở phiên mới (khởi động lạnh có chủ đích); id cũ vẫn còn trong `codex-sessions.log` |
| Log xác minh | `verify.log` (gitignore) | Truyền đường dẫn cho `--fix`, không dán nội dung |

## Skill và MCP dùng ở đâu

| Pha | Công cụ | Ghi chú |
| --- | --- | --- |
| 1 Plan | Grep/Read trực tiếp khi repo nhỏ; subagent `Explore` (Claude) khi cần quét rộng; tài liệu Next.js trong `node_modules/next/dist/docs/`; skill `engineering:architecture` (ADR) khi story cần chọn công nghệ, nếu có | Next.js 16.4 có thay đổi lớn — luôn đọc docs cục bộ |
| 2 Cooking | Skill `apple-design`; story React/Next: nêu quy tắc cụ thể của `react-best-practices` / `composition-patterns` để Codex áp dụng; [`docs/context/design-system.md`](../context/design-system.md); [`checklists/ui-spec.md`](checklists/ui-spec.md); skill `engineering:testing-strategy` nếu có | UI phải ghi đủ màu, bố cục, kích thước px, trạng thái. `apple-design` mâu thuẫn với `design-system.md` (ví dụ font hệ thống) → `design-system.md` thắng |
| 3 Implement | Codex; `node scripts/agents/verify.mjs` | Gói npm mới do điều phối viên cài trước (sandbox Codex không có mạng, `npm`/`npx` báo EPERM) |
| 3b Kiểm tra UI | Playwright MCP (subagent `ui-verifier`); skill `web-design-guidelines` | Chụp 375 / 768 / 1280 px, đọc lỗi console |
| 3c Sửa lỗi | Skill `systematic-debugging` (cả Codex khi `--fix`) | Tìm nguyên nhân gốc trước khi sửa |
| 4 PR | `gh` CLI | Rẻ token hơn MCP GitHub |
| 5 Review | Subagent `story-reviewer`; [`checklists/review.md`](checklists/review.md) | Chỉ đọc diff (bỏ file sinh tự động) + AC + `cooking.md` |
| 5b Sửa sau review | Skill `receiving-code-review` (cả Codex khi `--review`) | Kiểm chứng phát hiện trước khi sửa |
| DB (từ E00-US03) | Postgres local qua `compose.yaml` (`npm run db:start`), `npm run db:check`; psql chỉ đọc khi trỏ vào staging | Không bao giờ chạy lệnh ghi lên production |

Skill dùng chung nằm ở [`skills/`](skills/README.md) (nguồn chuẩn, đồng bộ sang `.claude/skills/`, `.agents/skills/` và `.agents/plugins/noidi/skills/` bằng `node scripts/agents/sync-skills.mjs`). `run-story` và `run-story-agy` là skill riêng của từng agent. Skill ghi "nếu có" là skill cài theo người dùng, không nằm trong repo; thiếu thì playbook vẫn chạy nhờ checklist riêng.

Cài đặt một lần: [`setup.md`](setup.md).

## Quy tắc tiết kiệm token

1. Mỗi phiên một story; xong thì `/clear` (Claude Code) hoặc mở phiên mới (Codex).
2. Chỉ đọc: file story, `docs/context/*.md`, và đoạn cần thiết của `docs/plan/*` (dùng `grep`, không đọc cả file).
3. Quét code: repo còn nhỏ hoặc biết file cần đọc → Grep/Read trực tiếp vài file; chỉ dùng subagent `Explore` khi phải quét rộng, và chỉ nhận đường dẫn + tóm tắt.
4. `cooking.md` phải **tự đủ** nhưng **không viết code hộ**: ghi chữ ký, file, giá trị bắt buộc, test; trỏ tới file đã có thay vì chép lại. Mục tiêu dưới khoảng 15 KB cho story 5 điểm.
5. Review chỉ đọc diff (bỏ file sinh tự động, xem `05-review.md`), AC và `cooking.md`. Vòng sau: reviewer **mới** với diff kể từ vòng trước, không resume reviewer cũ.
6. Lệnh kiểm tra in gọn: chỉ lấy phần lỗi (`| tail -n 60`). Lệnh CLI in dài (build, Docker, migration…) → ghi ra file rồi `grep`/`tail`, không đổ thẳng vào ngữ cảnh.
7. Trạng thái lưu ra file, phiên sau tiếp tục từ file — không làm lại.

## Quy tắc thao tác (cho điều phối viên)

1. Sửa file bằng tool Edit/Write hoặc script viết ra file. Không dùng `node -e` dài với `String.replace` để sửa file (`$'`, `$&` trong chuỗi thay thế bị hiểu là ký hiệu đặc biệt; escape `
` dễ sai) — cần thay chuỗi trong script thì dùng `split(a).join(b)`.
2. Không gọi `python` trên máy Windows của repo (có thể treo chờ stdin); dùng `node`.
3. Mỗi lệnh xác minh chạy riêng, đầu ra ghi vào file (`verify.log`…); không gộp nhiều bước dài bằng `&&` trong một lệnh.
4. Lệnh chờ lâu (Codex, CI, `npm run db:start`) chạy nền và chờ tín hiệu xong, không thăm dò liên tục.
5. Sau khi PR merge: `node scripts/agents/story.mjs cleanup` (về `main`, pull, xóa nhánh story đã merge).

## Quy tắc an toàn

- Không push thẳng lên `main`, không `--force`, không tự merge PR. Ngoại lệ duy nhất: `--force-with-lease` lên nhánh `story/*` của chính mình sau khi rebase.
- Không chạy Codex với `--dangerously-bypass-approvals-and-sandbox`: repo private gói free không bật được branch protection, sandbox là lớp chặn duy nhất của Codex.
- Không commit `.env*`, khóa API, token. Biến môi trường mới → thêm vào `.env.example` với giá trị giả.
- Migration chỉ chạy trên local hoặc staging. Lệnh xóa dữ liệu, thêm dịch vụ trả phí, tạo khóa API: hỏi bạn trước.
- Nội dung bài học không chứa thông tin nội bộ công ty.
