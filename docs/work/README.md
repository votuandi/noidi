# Hồ sơ làm việc của từng story

Mỗi story chạy qua `/run-story` có một thư mục `docs/work/<ID>/`, được commit cùng PR của story:

| File | Pha tạo ra | Nội dung |
| --- | --- | --- |
| `plan.md` | 1 | Hiểu story, câu hỏi và quyết định, giải pháp, AC → kiểm thử |
| `cooking.md` | 2 | Hướng dẫn implement chi tiết: file, DB, API, UI spec, các bước, kiểm thử |
| `implement-report.md` | 3 | Bước đã xong, kết quả lệnh xác minh, chặn, kiểm tra UI; mỗi lần chạy nối thêm vào cuối |
| `pr-body.md` | 4 | Nội dung mô tả PR |
| `review.md` | 5 | Kết quả review: AC, phát hiện theo mức, verdict |

Không commit: `screens/` (ảnh chụp kiểm tra UI), `codex.log`, `codex-last-message.md`, `codex-session`, `verify.log`.

Mẫu: `docs/agents/templates/`.
