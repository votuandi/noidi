# Playbook agent: `/run-story`

Một lệnh đưa một user story từ kế hoạch đến Pull Request đã review:

```
/run-story e01-us02            # Claude Code
$run-story e01-us02            # Codex, chỉ dự phòng khi không có Claude Code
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
| 4 · PR | Commit, push nhánh story, tạo PR | PR trên GitHub | — |
| 5 · Review | Review chéo (agent khác với agent đã code), sửa, push, cập nhật PR | `review.md` | Tối đa 2 vòng; **không tự merge** |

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

Vì sao Codex chỉ là dự phòng: trong sandbox trên Windows, Codex không có mạng, không dùng được `gh`, và `git` phải kèm `-c safe.directory=*`, nên pha 0, 4, 5 không tự chạy trọn được. Trong phiên tương tác, các lệnh đó cần bạn duyệt chạy ngoài sandbox.

Không có Codex trên máy, hoặc Codex lỗi do hạn mức/đăng nhập: pha 3 do một subagent của Claude Code làm, chỉ nhận `cooking.md` làm đầu vào.

## Bàn giao giữa các agent

Hai agent không dùng chung phiên: mọi ngữ cảnh đi qua file trong `docs/work/<ID>/`, mỗi lần khởi động lạnh là có chủ đích.

| Thứ | Ở đâu | Ghi chú |
| --- | --- | --- |
| Trạng thái pha | Frontmatter của story, `plan.md`, `cooking.md`, `review.md` | Commit ngay từ đầu pha 1 để đổi agent, đổi máy vẫn tiếp tục được |
| Link PR | `pr:` trong frontmatter `cooking.md` | Cho biết pha 4 đã xong |
| Báo cáo implement | `implement-report.md`, chỉ nối thêm vào cuối | Khối cuối là lần chạy mới nhất; Kiểm tra UI không bị đè |
| Phiên Codex | `codex-session` (gitignore) | `--fix` và `--review` tiếp tục phiên này, không đọc lại từ đầu |
| Log xác minh | `verify.log` (gitignore) | Truyền đường dẫn cho `--fix`, không dán nội dung |

## Skill và MCP dùng ở đâu

| Pha | Công cụ | Ghi chú |
| --- | --- | --- |
| 1 Plan | Subagent `Explore` (Claude) để quét code; tài liệu Next.js trong `node_modules/next/dist/docs/`; skill `engineering:architecture` (ADR) khi story cần chọn công nghệ, nếu có | Next.js 16.4 có thay đổi lớn — luôn đọc docs cục bộ |
| 2 Cooking | Skill `apple-design`; [`docs/context/design-system.md`](../context/design-system.md); [`checklists/ui-spec.md`](checklists/ui-spec.md); skill `engineering:testing-strategy` nếu có | UI phải ghi đủ màu, bố cục, kích thước px, trạng thái. `apple-design` mâu thuẫn với `design-system.md` (ví dụ font hệ thống) → `design-system.md` thắng |
| 3 Implement | Codex; `node scripts/agents/verify.mjs` | Gói npm mới do điều phối viên cài trước (sandbox Codex không có mạng, `npm`/`npx` báo EPERM) |
| 3b Kiểm tra UI | Playwright MCP (subagent `ui-verifier`) | Chụp 375 / 768 / 1280 px, đọc lỗi console |
| 4 PR | `gh` CLI | Rẻ token hơn MCP GitHub |
| 5 Review | Subagent `story-reviewer`; skill `code-review` nếu có; [`checklists/review.md`](checklists/review.md) | Chỉ đọc diff + AC + `cooking.md` |
| DB (từ E00-US03) | Supabase CLI; Supabase MCP chỉ ở chế độ read-only, project staging | Không bao giờ chạy lệnh ghi lên production |

Skill ghi "nếu có" là skill cài theo người dùng, không nằm trong repo; thiếu thì playbook vẫn chạy nhờ checklist riêng. Trong repo chỉ có `run-story` và `apple-design`, có ở cả hai agent.

Cài đặt một lần: [`setup.md`](setup.md).

## Quy tắc tiết kiệm token

1. Mỗi phiên một story; xong thì `/clear` (Claude Code) hoặc mở phiên mới (Codex).
2. Chỉ đọc: file story, `docs/context/*.md`, và đoạn cần thiết của `docs/plan/*` (dùng `grep`, không đọc cả file).
3. Quét code bằng subagent `Explore`, nhận lại đường dẫn + tóm tắt, không đổ cả file vào ngữ cảnh chính.
4. `cooking.md` phải **tự đủ**: người implement không cần đọc plan hay khám phá repo.
5. Review chỉ đọc `git diff main...HEAD`, AC và `cooking.md`.
6. Lệnh kiểm tra in gọn: chỉ lấy phần lỗi (`| tail -n 60`).
7. Trạng thái lưu ra file, phiên sau tiếp tục từ file — không làm lại.

## Quy tắc an toàn

- Không push thẳng lên `main`, không `--force`, không tự merge PR. Ngoại lệ duy nhất: `--force-with-lease` lên nhánh `story/*` của chính mình sau khi rebase.
- Không chạy Codex với `--dangerously-bypass-approvals-and-sandbox`: repo private gói free không bật được branch protection, sandbox là lớp chặn duy nhất của Codex.
- Không commit `.env*`, khóa API, token. Biến môi trường mới → thêm vào `.env.example` với giá trị giả.
- Migration chỉ chạy trên local hoặc staging. Lệnh xóa dữ liệu, thêm dịch vụ trả phí, tạo khóa API: hỏi bạn trước.
- Nội dung bài học không chứa thông tin nội bộ công ty.
